import { useAtomValue } from "@effect/atom-react";
import { scopeProjectRef, scopeThreadRef } from "@t3tools/client-runtime/environment";
import type { EnvironmentId, ProjectId, ThreadId } from "@t3tools/contracts";
import { threadContextRecord } from "@t3tools/shared/composerContextReferences";
import { useLocation, useRouter } from "@tanstack/react-router";
import {
  ArrowLeftIcon,
  ArrowUpRightIcon,
  BotIcon,
  ChevronDownIcon,
  ChevronRightIcon,
  FolderIcon,
  GitBranchIcon,
  GlobeIcon,
  KeyboardIcon,
  LayersIcon,
  Link2Icon,
  Maximize2Icon,
  MinusIcon,
  MonitorIcon,
  PinIcon,
  PinOffIcon,
  PlusIcon,
  SearchIcon,
  StickyNoteIcon,
  Trash2Icon,
  Unlink2Icon,
  XIcon,
} from "lucide-react";
import { type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from "react";

import { ProviderInstanceIcon } from "../components/chat/ProviderInstanceIcon";
import { sidebarProviderEntriesAtom } from "../components/Sidebar";
import { type DraftId, useComposerDraftStore } from "../composerDraftStore";
import { useNewThreadHandler } from "../hooks/useHandleNewThread";
import { cn } from "../lib/utils";
import { useProjects } from "../state/entities";
import {
  type CanvasEdge,
  type CanvasFrame,
  type CanvasLayoutMode,
  type CanvasPersistedState,
  type CanvasScope,
  type CanvasStickyNote,
  type CanvasWebPreview,
  CARD_H,
  CARD_W,
  type Point,
  type SpatialDirection,
  buildJumpHintMap,
  computeCanvasLayout,
  computeEdgePath,
  findSpatialNeighbor,
  getLinkedNeighbors,
  loadCanvasState,
  saveCanvasState,
} from "./canvasLayout";
import type { CustomThreadItem } from "./types";
import { useCustomThreadsData } from "./useCustomThreadsData";
import { useCustomWorkspaceStore } from "./workspaceStore";

function formatRelativeShort(ms: number): string {
  const sec = Math.max(0, Math.floor((Date.now() - ms) / 1000));
  if (sec < 60) return `${sec}s`;
  const min = Math.floor(sec / 60);
  if (min < 60) return `${min}m`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return `${hr}h`;
  return `${Math.floor(hr / 24)}d`;
}

function parseLiveThreadKey(pathname: string): string | null {
  const parts = pathname.split("/").filter(Boolean);
  if (
    parts.length === 2 &&
    parts[0] &&
    parts[1] &&
    parts[0] !== "draft" &&
    parts[0] !== "settings" &&
    parts[0] !== "projects"
  ) {
    return `${parts[0]}:${parts[1]}`;
  }
  return null;
}

interface QuickViewSession {
  mode: "thread" | "draft";
  threadKey?: string;
  draftId?: DraftId;
  title: string;
  subtitle: string;
  groupId: string | null;
  sourceThreadKey?: string | null;
  sourceThreadTitle?: string | null;
  attachedContext?: boolean;
  spawnPoint?: Point | null;
}

interface ContextMenuState {
  clientX: number;
  clientY: number;
  worldPoint: Point;
  kind: "canvas" | "card" | "frame";
  threadKey?: string;
  frameId?: string;
}

interface PlusMenuState {
  threadKey: string;
  clientX: number;
  clientY: number;
}

export function CustomCanvasView({ children }: { children: ReactNode }) {
  const router = useRouter();
  const location = useLocation();
  const handleNewThread = useNewThreadHandler();
  const realProjects = useProjects();
  const providerEntriesByEnv = useAtomValue(sidebarProviderEntriesAtom);

  const groups = useCustomWorkspaceStore((s) => s.groups);
  const parentByThreadKey = useCustomWorkspaceStore((s) => s.parentByThreadKey);
  const threadLinks = useCustomWorkspaceStore((s) => s.threadLinks);
  const addThreadLink = useCustomWorkspaceStore((s) => s.addThreadLink);
  const removeThreadLink = useCustomWorkspaceStore((s) => s.removeThreadLink);
  const assignThreadToGroup = useCustomWorkspaceStore((s) => s.assignThreadToGroup);
  const closeSurface = useCustomWorkspaceStore((s) => s.closeSurface);
  const openTab = useCustomWorkspaceStore((s) => s.openTab);
  const setSelectedDemoThreadKey = useCustomWorkspaceStore((s) => s.setSelectedDemoThreadKey);

  const { environments, allThreads, groupOfThread } = useCustomThreadsData();

  const [persisted, setPersisted] = useState<CanvasPersistedState>(() => loadCanvasState());
  const [envFilter, setEnvFilter] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [machinesOpen, setMachinesOpen] = useState(false);
  const [newThreadMenuOpen, setNewThreadMenuOpen] = useState(false);
  const [newThreadFilter, setNewThreadFilter] = useState("");
  const [newThreadGroupId, setNewThreadGroupId] = useState<string>("");
  const [shelfCollapsed, setShelfCollapsed] = useState(false);
  const [kbdHelpOpen, setKbdHelpOpen] = useState(false);

  // Camera transform: screen = world * zoom + pan
  const [camera, setCamera] = useState<{ x: number; y: number; zoom: number }>({
    x: 24,
    y: 24,
    zoom: 1,
  });
  const hasAutoFittedRef = useRef(false);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  // Focus, keyboard jump hints, connect mode, menus, Quick View
  const [focusedKey, setFocusedKey] = useState<string | null>(null);
  const [hintMode, setHintMode] = useState(false);
  const [connectFromKey, setConnectFromKey] = useState<string | null>(null);
  const [connectLabel, setConnectLabel] = useState("");
  const [selectedEdgeId, setSelectedEdgeId] = useState<string | null>(null);
  const [plusMenu, setPlusMenu] = useState<PlusMenuState | null>(null);
  const [contextMenu, setContextMenu] = useState<ContextMenuState | null>(null);
  const [ctxProjectFilter, setCtxProjectFilter] = useState("");
  const [quickView, setQuickView] = useState<QuickViewSession | null>(null);

  // Persist canvas state
  useEffect(() => {
    saveCanvasState(persisted);
  }, [persisted]);

  const updatePersisted = useCallback(
    (updater: (prev: CanvasPersistedState) => CanvasPersistedState) => {
      setPersisted((prev) => updater(prev));
    },
    [],
  );

  // Active projects grouped by environment for launching real threads
  const projectsByEnv = useMemo(() => {
    const envLabelMap = new Map(environments.map((e) => [e.id, e]));
    const map = new Map<
      string,
      {
        environmentId: string;
        label: string;
        connected: boolean;
        projects: Array<{ id: string; title: string }>;
      }
    >();
    for (const env of environments) {
      if (env.isDemo) continue;
      map.set(env.id, {
        environmentId: env.id,
        label: env.label,
        connected: env.connected,
        projects: [],
      });
    }
    for (const p of realProjects) {
      if (p.archivedAt != null) continue;
      const eid = String(p.environmentId);
      let bucket = map.get(eid);
      if (!bucket) {
        const meta = envLabelMap.get(eid);
        bucket = {
          environmentId: eid,
          label: meta?.label ?? eid,
          connected: meta?.connected ?? true,
          projects: [],
        };
        map.set(eid, bucket);
      }
      bucket.projects.push({ id: String(p.id), title: p.title });
    }
    return [...map.values()].filter((b) => b.projects.length > 0);
  }, [environments, realProjects]);

  const defaultProjectTarget = useMemo(() => {
    const preferredEnv =
      envFilter !== "all"
        ? projectsByEnv.find((e) => e.environmentId === envFilter)
        : projectsByEnv[0];
    const bucket = preferredEnv ?? projectsByEnv[0];
    const proj = bucket?.projects[0];
    if (!bucket || !proj) return null;
    return {
      environmentId: bucket.environmentId,
      projectId: proj.id,
      environmentLabel: bucket.label,
      projectName: proj.title,
    };
  }, [projectsByEnv, envFilter]);

  const threadByKey = useMemo(
    () => new Map(allThreads.map((t) => [t.key, t])),
    [allThreads],
  );

  const activePinnedSpots = persisted.pinnedSpots[persisted.mode];

  // Auto-switch from "live" to "24h" on first open if nothing is live/pinned
  const hasAutoScopedRef = useRef(false);
  useEffect(() => {
    if (hasAutoScopedRef.current) return;
    if (allThreads.length === 0) return;
    hasAutoScopedRef.current = true;
    if (persisted.scope === "live") {
      const anyLive = allThreads.some(
        (t) =>
          t.status !== "archived" &&
          (t.status === "working" || t.hasPendingApproval || t.pinned || Boolean(activePinnedSpots[t.key])),
      );
      if (!anyLive) {
        updatePersisted((prev) => ({ ...prev, scope: "24h" }));
      }
    }
  }, [allThreads, persisted.scope, activePinnedSpots, updatePersisted]);

  // Compute visible threads for current scope + machine + search (retaining linked parents/spokes!)
  const { visibleThreads, shelfThreads } = useMemo(() => {
    const now = Date.now();
    const q = searchQuery.trim().toLowerCase();
    const unarchived = allThreads.filter((t) => {
      if (t.status === "archived") return false;
      if (envFilter !== "all" && t.environmentId !== envFilter) return false;
      return true;
    });

    const matchesScope = (t: CustomThreadItem): boolean => {
      if (activePinnedSpots[t.key]) return true;
      if (persisted.scope === "all") return true;
      if (persisted.scope === "live") {
        return t.status === "working" || t.hasPendingApproval || t.pinned;
      }
      if (persisted.scope === "24h") {
        return t.status === "working" || t.hasPendingApproval || now - t.updatedAtMs <= 24 * 3600 * 1000;
      }
      return t.status === "working" || t.hasPendingApproval || now - t.updatedAtMs <= 7 * 24 * 3600 * 1000;
    };

    const matchesSearch = (t: CustomThreadItem): boolean => {
      if (!q) return true;
      const gName = groupOfThread.get(t.key)
        ? groups.find((g) => g.id === groupOfThread.get(t.key))?.name ?? ""
        : "";
      return (
        t.title.toLowerCase().includes(q) ||
        t.projectName.toLowerCase().includes(q) ||
        t.environmentLabel.toLowerCase().includes(q) ||
        (t.branch?.toLowerCase().includes(q) ?? false) ||
        gName.toLowerCase().includes(q)
      );
    };

    const seedSet = new Set<string>();
    for (const t of unarchived) {
      if (matchesScope(t) && matchesSearch(t)) {
        seedSet.add(t.key);
      }
    }

    // Pull in directly linked parents/hubs so context edges never dangle
    const expanded = new Set<string>(seedSet);
    const unarchivedMap = new Map(unarchived.map((t) => [t.key, t]));
    for (const key of seedSet) {
      const t = unarchivedMap.get(key);
      if (!t) continue;
      if (t.nativeParentKey && unarchivedMap.has(t.nativeParentKey)) {
        expanded.add(t.nativeParentKey);
      }
      const mp = parentByThreadKey[key];
      if (mp && unarchivedMap.has(mp)) expanded.add(mp);
    }
    for (const link of threadLinks) {
      if (seedSet.has(link.fromKey) && unarchivedMap.has(link.toKey)) expanded.add(link.toKey);
      if (seedSet.has(link.toKey) && unarchivedMap.has(link.fromKey)) expanded.add(link.fromKey);
    }

    const visible = unarchived.filter((t) => expanded.has(t.key));
    const shelf = unarchived.filter(
      (t) =>
        !expanded.has(t.key) &&
        t.status !== "settled" &&
        matchesSearch(t),
    );
    return { visibleThreads: visible, shelfThreads: shelf };
  }, [
    allThreads,
    envFilter,
    searchQuery,
    persisted.scope,
    activePinnedSpots,
    groupOfThread,
    groups,
    parentByThreadKey,
    threadLinks,
  ]);

  const layout = useMemo(
    () =>
      computeCanvasLayout({
        mode: persisted.mode,
        visibleThreads,
        groups,
        environments,
        groupOfThread,
        parentByThreadKey,
        threadLinks,
        pinnedSpots: activePinnedSpots,
        collapsedFrames: persisted.collapsedFrames,
      }),
    [
      persisted.mode,
      visibleThreads,
      groups,
      environments,
      groupOfThread,
      parentByThreadKey,
      threadLinks,
      activePinnedSpots,
      persisted.collapsedFrames,
    ],
  );

  const { keyToHint, hintToKey } = useMemo(() => buildJumpHintMap(layout.nodes), [layout.nodes]);

  const linkedCountByKey = useMemo(() => {
    const counts = new Map<string, number>();
    for (const e of layout.edges) {
      counts.set(e.fromKey, (counts.get(e.fromKey) ?? 0) + 1);
      counts.set(e.toKey, (counts.get(e.toKey) ?? 0) + 1);
    }
    return counts;
  }, [layout.edges]);

  // Keep focusedKey valid when visible threads change
  useEffect(() => {
    if (focusedKey && !layout.nodeByKey.has(focusedKey)) {
      setFocusedKey(layout.nodes[0]?.thread.key ?? null);
    } else if (!focusedKey && layout.nodes.length > 0) {
      setFocusedKey(layout.nodes[0]!.thread.key);
    }
  }, [focusedKey, layout.nodeByKey, layout.nodes]);

  const fitView = useCallback(() => {
    const el = stageRef.current;
    if (!el) return;
    const vw = el.clientWidth;
    const vh = el.clientHeight;
    if (vw <= 0 || vh <= 0) return;
    const pad = 72;
    const bw = layout.bounds.w + pad * 2;
    const bh = layout.bounds.h + pad * 2;
    const zoom = Math.max(0.35, Math.min(1.05, Math.min(vw / bw, vh / bh)));
    const x = (vw - layout.bounds.w * zoom) / 2 - layout.bounds.x * zoom;
    const y = (vh - layout.bounds.h * zoom) / 2 - layout.bounds.y * zoom;
    setCamera({ x, y, zoom });
  }, [layout.bounds]);

  useEffect(() => {
    if (hasAutoFittedRef.current || layout.nodes.length === 0) return;
    hasAutoFittedRef.current = true;
    const id = requestAnimationFrame(() => fitView());
    return () => cancelAnimationFrame(id);
  }, [layout.nodes.length, fitView]);

  const centerOnNode = useCallback(
    (key: string) => {
      const node = layout.nodeByKey.get(key);
      const el = stageRef.current;
      if (!node || !el) return;
      const vw = el.clientWidth;
      const vh = el.clientHeight;
      setCamera((prev) => ({
        ...prev,
        x: vw / 2 - (node.rect.x + node.rect.w / 2) * prev.zoom,
        y: vh / 2 - (node.rect.y + node.rect.h / 2) * prev.zoom,
      }));
    },
    [layout.nodeByKey],
  );

  // Draft -> Live Thread Promotion tracker while Quick View is open!
  useEffect(() => {
    if (!quickView || quickView.mode !== "draft") return;
    const liveKey = parseLiveThreadKey(location.pathname);
    if (!liveKey) return;

    // A draft launched inside Quick View just got sent and promoted!
    if (quickView.groupId) {
      assignThreadToGroup(liveKey, quickView.groupId);
    }
    if (quickView.sourceThreadKey && quickView.sourceThreadKey !== liveKey) {
      addThreadLink(
        quickView.sourceThreadKey,
        liveKey,
        "branch",
        quickView.attachedContext ? "w/ context" : "branched",
      );
    }
    if (quickView.spawnPoint) {
      const pt = quickView.spawnPoint;
      updatePersisted((prev) => ({
        ...prev,
        pinnedSpots: {
          ...prev.pinnedSpots,
          [prev.mode]: {
            ...prev.pinnedSpots[prev.mode],
            [liveKey]: pt,
          },
        },
      }));
    }

    const promoted = threadByKey.get(liveKey);
    setFocusedKey(liveKey);
    setQuickView({
      mode: "thread",
      threadKey: liveKey,
      title: promoted?.title ?? "New thread",
      subtitle: quickView.subtitle,
      groupId: quickView.groupId,
      sourceThreadKey: quickView.sourceThreadKey ?? null,
      sourceThreadTitle: quickView.sourceThreadTitle ?? null,
    });
  }, [
    location.pathname,
    quickView,
    assignThreadToGroup,
    addThreadLink,
    updatePersisted,
    threadByKey,
  ]);

  const openThreadInQuickView = useCallback(
    (thread: CustomThreadItem) => {
      setFocusedKey(thread.key);
      setPlusMenu(null);
      setContextMenu(null);
      if (thread.isDemo) {
        setSelectedDemoThreadKey(thread.key);
        closeSurface();
        return;
      }
      void router.navigate({
        to: "/$environmentId/$threadId",
        params: { environmentId: thread.environmentId, threadId: thread.id },
      });
      setQuickView({
        mode: "thread",
        threadKey: thread.key,
        title: thread.title,
        subtitle: `${thread.environmentLabel} · ${thread.projectName}`,
        groupId: groupOfThread.get(thread.key) ?? null,
      });
    },
    [router, groupOfThread, setSelectedDemoThreadKey, closeSurface],
  );

  const openThreadFull = useCallback(
    (thread: CustomThreadItem, asTab = false) => {
      if (asTab) openTab(thread.key);
      setQuickView(null);
      closeSurface();
      if (thread.isDemo) {
        setSelectedDemoThreadKey(thread.key);
      } else {
        void router.navigate({
          to: "/$environmentId/$threadId",
          params: { environmentId: thread.environmentId, threadId: thread.id },
        });
      }
    },
    [openTab, closeSurface, setSelectedDemoThreadKey, router],
  );

  const launchDraftInQuickView = useCallback(
    async (opts: {
      environmentId: string;
      projectId: string;
      environmentLabel: string;
      projectName: string;
      groupId?: string | null;
      sourceThread?: CustomThreadItem | null;
      attachSourceContext?: boolean;
      spawnPoint?: Point | null;
    }) => {
      setPlusMenu(null);
      setContextMenu(null);
      setNewThreadMenuOpen(false);
      const ref = scopeProjectRef(
        opts.environmentId as EnvironmentId,
        opts.projectId as ProjectId,
      );
      const opened = await handleNewThread(ref);
      if (!opened) return;
      if (opts.attachSourceContext && opts.sourceThread && !opts.sourceThread.isDemo) {
        const record = threadContextRecord(
          scopeThreadRef(
            opts.sourceThread.environmentId as EnvironmentId,
            opts.sourceThread.id as ThreadId,
          ),
          opts.sourceThread.title,
        );
        useComposerDraftStore
          .getState()
          .addThreadContexts(opened.draftId, [record], { insertAtCaret: false });
      }
      setQuickView({
        mode: "draft",
        draftId: opened.draftId,
        title: opts.sourceThread ? `Branch from "${opts.sourceThread.title}"` : "New thread",
        subtitle: `${opts.environmentLabel} · ${opts.projectName}`,
        groupId: opts.groupId ?? null,
        sourceThreadKey: opts.sourceThread?.key ?? null,
        sourceThreadTitle: opts.sourceThread?.title ?? null,
        attachedContext: Boolean(opts.attachSourceContext && opts.sourceThread),
        spawnPoint: opts.spawnPoint ?? null,
      });
    },
    [handleNewThread],
  );

  const branchFromThread = useCallback(
    (source: CustomThreadItem, attachContext: boolean) => {
      const sourceNode = layout.nodeByKey.get(source.key);
      const spawnPoint: Point | null = sourceNode
        ? {
            x: sourceNode.rect.x + CARD_W + 72,
            y: sourceNode.rect.y + 18,
          }
        : null;
      void launchDraftInQuickView({
        environmentId: source.environmentId,
        projectId: source.projectId,
        environmentLabel: source.environmentLabel,
        projectName: source.projectName,
        groupId: groupOfThread.get(source.key) ?? null,
        sourceThread: source,
        attachSourceContext: attachContext,
        spawnPoint,
      });
    },
    [layout.nodeByKey, launchDraftInQuickView, groupOfThread],
  );

  const completeConnection = useCallback(
    (targetKey: string) => {
      if (!connectFromKey || connectFromKey === targetKey) {
        setConnectFromKey(null);
        setConnectLabel("");
        return;
      }
      addThreadLink(connectFromKey, targetKey, "related", connectLabel || undefined);
      setConnectFromKey(null);
      setConnectLabel("");
      setHintMode(false);
      setFocusedKey(targetKey);
    },
    [connectFromKey, connectLabel, addThreadLink],
  );

  const addStickyNote = useCallback(
    (worldPt?: Point) => {
      const el = stageRef.current;
      const pt =
        worldPt ??
        (el
          ? {
              x: (el.clientWidth / 2 - camera.x) / camera.zoom - 130,
              y: (el.clientHeight / 2 - camera.y) / camera.zoom - 90,
            }
          : { x: 120, y: 120 });
      const note: CanvasStickyNote = {
        id: `note-${Date.now().toString(36)}`,
        x: pt.x,
        y: pt.y,
        w: 260,
        h: 180,
        title: "Note",
        text: "",
      };
      updatePersisted((prev) => ({ ...prev, notes: [...prev.notes, note] }));
      setContextMenu(null);
    },
    [camera, updatePersisted],
  );

  const addWebPreview = useCallback(
    (worldPt?: Point) => {
      const el = stageRef.current;
      const pt =
        worldPt ??
        (el
          ? {
              x: (el.clientWidth / 2 - camera.x) / camera.zoom - 220,
              y: (el.clientHeight / 2 - camera.y) / camera.zoom - 150,
            }
          : { x: 160, y: 160 });
      const preview: CanvasWebPreview = {
        id: `prev-${Date.now().toString(36)}`,
        x: pt.x,
        y: pt.y,
        w: 440,
        h: 320,
        url: "http://localhost:3000",
      };
      updatePersisted((prev) => ({ ...prev, previews: [...prev.previews, preview] }));
      setContextMenu(null);
    },
    [camera, updatePersisted],
  );

  const pinThreadToSpot = useCallback(
    (threadKey: string, pt: Point) => {
      updatePersisted((prev) => ({
        ...prev,
        pinnedSpots: {
          ...prev.pinnedSpots,
          [prev.mode]: {
            ...prev.pinnedSpots[prev.mode],
            [threadKey]: pt,
          },
        },
      }));
    },
    [updatePersisted],
  );

  const unpinThreadSpot = useCallback(
    (threadKey: string) => {
      updatePersisted((prev) => {
        const nextModeSpots = { ...prev.pinnedSpots[prev.mode] };
        delete nextModeSpots[threadKey];
        return {
          ...prev,
          pinnedSpots: {
            ...prev.pinnedSpots,
            [prev.mode]: nextModeSpots,
          },
        };
      });
    },
    [updatePersisted],
  );

  // Panning & wheel zooming
  const dragRef = useRef<
    | { kind: "pan"; startX: number; startY: number; origX: number; origY: number }
    | {
        kind: "node";
        threadKey: string;
        startX: number;
        startY: number;
        origX: number;
        origY: number;
        moved: boolean;
      }
    | { kind: "note"; id: string; startX: number; startY: number; origX: number; origY: number }
    | { kind: "preview"; id: string; startX: number; startY: number; origX: number; origY: number }
    | null
  >(null);

  const onStagePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    const target = e.target as HTMLElement;
    if (target.closest("[data-canvas-interactive]")) return;
    setPlusMenu(null);
    setContextMenu(null);
    setSelectedEdgeId(null);
    setMachinesOpen(false);
    setNewThreadMenuOpen(false);
    dragRef.current = {
      kind: "pan",
      startX: e.clientX,
      startY: e.clientY,
      origX: camera.x,
      origY: camera.y,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const onStagePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag) return;
    if (drag.kind === "pan") {
      setCamera((prev) => ({
        ...prev,
        x: drag.origX + (e.clientX - drag.startX),
        y: drag.origY + (e.clientY - drag.startY),
      }));
      return;
    }
    const dx = (e.clientX - drag.startX) / camera.zoom;
    const dy = (e.clientY - drag.startY) / camera.zoom;
    if (drag.kind === "node") {
      if (!drag.moved && Math.hypot(e.clientX - drag.startX, e.clientY - drag.startY) < 5) {
        return;
      }
      drag.moved = true;
      pinThreadToSpot(drag.threadKey, { x: drag.origX + dx, y: drag.origY + dy });
    } else if (drag.kind === "note") {
      updatePersisted((prev) => ({
        ...prev,
        notes: prev.notes.map((n) =>
          n.id === drag.id ? { ...n, x: drag.origX + dx, y: drag.origY + dy } : n,
        ),
      }));
    } else if (drag.kind === "preview") {
      updatePersisted((prev) => ({
        ...prev,
        previews: prev.previews.map((p) =>
          p.id === drag.id ? { ...p, x: drag.origX + dx, y: drag.origY + dy } : p,
        ),
      }));
    }
  };

  const onStagePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    dragRef.current = null;
    if (drag && e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
  };

  const onStageWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    if (quickView) return;
    const el = stageRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const mx = e.clientX - rect.left;
    const my = e.clientY - rect.top;

    // Pinch or normal wheel zooms toward cursor; Shift+wheel pans
    if (e.shiftKey && !e.ctrlKey) {
      setCamera((prev) => ({ ...prev, x: prev.x - e.deltaX - e.deltaY, y: prev.y }));
      return;
    }
    e.preventDefault();
    const factor = Math.exp(-e.deltaY * (e.ctrlKey ? 0.008 : 0.0018));
    setCamera((prev) => {
      const nextZoom = Math.max(0.28, Math.min(2.2, prev.zoom * factor));
      const scale = nextZoom / prev.zoom;
      return {
        zoom: nextZoom,
        x: mx - (mx - prev.x) * scale,
        y: my - (my - prev.y) * scale,
      };
    });
  };

  // Keyboard-first navigation!
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isTyping =
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable);

      if (e.key === "Escape") {
        if (connectFromKey) {
          e.preventDefault();
          e.stopPropagation();
          setConnectFromKey(null);
          setConnectLabel("");
          return;
        }
        if (hintMode) {
          e.preventDefault();
          e.stopPropagation();
          setHintMode(false);
          return;
        }
        if (plusMenu || contextMenu || newThreadMenuOpen || machinesOpen || kbdHelpOpen) {
          e.preventDefault();
          e.stopPropagation();
          setPlusMenu(null);
          setContextMenu(null);
          setNewThreadMenuOpen(false);
          setMachinesOpen(false);
          setKbdHelpOpen(false);
          return;
        }
        if (quickView && !isTyping) {
          e.preventDefault();
          e.stopPropagation();
          setQuickView(null);
          return;
        }
        return;
      }

      // While Quick View is open or user is typing, never intercept canvas hotkeys
      if (quickView || isTyping || e.metaKey || e.ctrlKey || e.altKey) return;

      const lower = e.key.toLowerCase();

      // Jump-hint key resolution (when g hint mode OR connect mode is active)
      if ((hintMode || connectFromKey) && lower.length === 1 && hintToKey.has(lower)) {
        const hit = hintToKey.get(lower)!;
        e.preventDefault();
        if (connectFromKey) {
          completeConnection(hit);
        } else {
          setFocusedKey(hit);
          centerOnNode(hit);
          setHintMode(false);
        }
        return;
      }

      if (lower === "/") {
        e.preventDefault();
        searchInputRef.current?.focus();
        searchInputRef.current?.select();
        return;
      }

      if (lower === "g") {
        e.preventDefault();
        setHintMode((v) => !v);
        return;
      }

      if (lower === "f") {
        e.preventDefault();
        fitView();
        return;
      }

      if (e.key === "0") {
        e.preventDefault();
        setCamera((prev) => ({ ...prev, zoom: 1 }));
        return;
      }

      if (e.key === "=" || e.key === "+") {
        if (e.key === "+" && focusedKey) {
          const node = layout.nodeByKey.get(focusedKey);
          if (node) {
            e.preventDefault();
            branchFromThread(node.thread, true);
            return;
          }
        }
        e.preventDefault();
        setCamera((prev) => ({ ...prev, zoom: Math.min(2.2, prev.zoom * 1.15) }));
        return;
      }

      if (e.key === "-") {
        e.preventDefault();
        setCamera((prev) => ({ ...prev, zoom: Math.max(0.28, prev.zoom / 1.15) }));
        return;
      }

      if (lower === "?") {
        e.preventDefault();
        setKbdHelpOpen((v) => !v);
        return;
      }

      // Spatial jump: Arrow keys or hjkl
      const dirMap: Record<string, SpatialDirection> = {
        ArrowLeft: "left",
        ArrowRight: "right",
        ArrowUp: "up",
        ArrowDown: "down",
        h: "left",
        l: "right",
        k: "up",
        j: "down",
      };
      const dir = dirMap[e.key] ?? dirMap[lower];
      if (dir && layout.nodes.length > 0) {
        e.preventDefault();
        const cur = focusedKey ?? layout.nodes[0]!.thread.key;
        const next = findSpatialNeighbor(cur, dir, layout.nodes);
        if (next) {
          setFocusedKey(next);
          centerOnNode(next);
        }
        return;
      }

      // Tab / Shift+Tab: cycle across linked threads (hub <-> spokes), falling back to all cards
      if (e.key === "Tab" && layout.nodes.length > 0) {
        e.preventDefault();
        const cur = focusedKey ?? layout.nodes[0]!.thread.key;
        const linked = getLinkedNeighbors(cur, layout.edges);
        let nextKey: string | null = null;
        if (linked.length > 0) {
          const ring = [cur, ...linked];
          const idx = ring.indexOf(cur);
          const delta = e.shiftKey ? -1 : 1;
          nextKey = ring[(idx + delta + ring.length) % ring.length] ?? null;
        } else {
          const allKeys = layout.nodes.map((n) => n.thread.key);
          const idx = Math.max(0, allKeys.indexOf(cur));
          const delta = e.shiftKey ? -1 : 1;
          nextKey = allKeys[(idx + delta + allKeys.length) % allKeys.length] ?? null;
        }
        if (nextKey) {
          setFocusedKey(nextKey);
          centerOnNode(nextKey);
        }
        return;
      }

      if (e.key === "Enter" && focusedKey) {
        const node = layout.nodeByKey.get(focusedKey);
        if (node) {
          e.preventDefault();
          openThreadInQuickView(node.thread);
        }
        return;
      }

      if (lower === "o" && focusedKey) {
        const node = layout.nodeByKey.get(focusedKey);
        if (node) {
          e.preventDefault();
          openThreadFull(node.thread);
        }
        return;
      }

      if (lower === "b" && focusedKey) {
        const node = layout.nodeByKey.get(focusedKey);
        if (node) {
          e.preventDefault();
          branchFromThread(node.thread, true);
        }
        return;
      }

      if (lower === "c" && focusedKey) {
        e.preventDefault();
        setConnectFromKey(focusedKey);
        setHintMode(true);
        return;
      }

      if (lower === "n") {
        e.preventDefault();
        setNewThreadMenuOpen((v) => !v);
      }
    };

    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [
    connectFromKey,
    hintMode,
    plusMenu,
    contextMenu,
    newThreadMenuOpen,
    machinesOpen,
    kbdHelpOpen,
    quickView,
    hintToKey,
    completeConnection,
    centerOnNode,
    fitView,
    focusedKey,
    layout.nodeByKey,
    layout.nodes,
    layout.edges,
    branchFromThread,
    openThreadInQuickView,
    openThreadFull,
  ]);

  const stageContextMenu = (
    e: React.MouseEvent,
    kind: "canvas" | "card" | "frame",
    extra?: { threadKey?: string; frameId?: string },
  ) => {
    e.preventDefault();
    e.stopPropagation();
    const el = stageRef.current;
    const rect = el?.getBoundingClientRect();
    const worldPoint: Point = rect
      ? {
          x: (e.clientX - rect.left - camera.x) / camera.zoom,
          y: (e.clientY - rect.top - camera.y) / camera.zoom,
        }
      : { x: 120, y: 120 };
    setPlusMenu(null);
    setCtxProjectFilter("");
    setContextMenu({
      clientX: e.clientX,
      clientY: e.clientY,
      worldPoint,
      kind,
      ...(extra?.threadKey ? { threadKey: extra.threadKey } : {}),
      ...(extra?.frameId ? { frameId: extra.frameId } : {}),
    });
  };

  const toggleFrameCollapsed = (frameId: string) => {
    updatePersisted((prev) => ({
      ...prev,
      collapsedFrames: {
        ...prev.collapsedFrames,
        [frameId]: !prev.collapsedFrames[frameId],
      },
    }));
  };

  const launchFromFrame = (frame: CanvasFrame) => {
    if (frame.environmentId && frame.projectId) {
      const env = environments.find((e) => e.id === frame.environmentId);
      void launchDraftInQuickView({
        environmentId: frame.environmentId,
        projectId: frame.projectId,
        environmentLabel: env?.label ?? frame.environmentId,
        projectName: frame.title,
        spawnPoint: { x: frame.rect.x + 24, y: frame.rect.y + frame.rect.h - 24 },
      });
      return;
    }
    const target =
      (frame.environmentId
        ? projectsByEnv.find((e) => e.environmentId === frame.environmentId)
        : null) ?? projectsByEnv[0];
    const proj = target?.projects[0];
    if (target && proj) {
      void launchDraftInQuickView({
        environmentId: target.environmentId,
        projectId: proj.id,
        environmentLabel: target.label,
        projectName: proj.title,
        groupId: frame.groupId ?? null,
        spawnPoint: { x: frame.rect.x + 24, y: frame.rect.y + frame.rect.h - 24 },
      });
    } else {
      setNewThreadGroupId(frame.groupId ?? "");
      setNewThreadMenuOpen(true);
    }
  };

  const workingCount = visibleThreads.filter((t) => t.status === "working").length;
  const needsInputThreads = visibleThreads.filter((t) => t.hasPendingApproval);
  const onlineCount = environments.filter((e) => e.connected).length;

  const selectedEdge: CanvasEdge | null = selectedEdgeId
    ? layout.edges.find((e) => e.id === selectedEdgeId) ?? null
    : null;

  const filteredProjectsByEnv = useMemo(() => {
    const q = (newThreadMenuOpen ? newThreadFilter : ctxProjectFilter).trim().toLowerCase();
    if (!q) return projectsByEnv;
    return projectsByEnv
      .map((env) => ({
        ...env,
        projects: env.projects.filter(
          (p) => p.title.toLowerCase().includes(q) || env.label.toLowerCase().includes(q),
        ),
      }))
      .filter((env) => env.projects.length > 0);
  }, [projectsByEnv, newThreadMenuOpen, newThreadFilter, ctxProjectFilter]);

  const contextThread = contextMenu?.threadKey
    ? threadByKey.get(contextMenu.threadKey) ?? null
    : null;
  const contextFrame = contextMenu?.frameId
    ? layout.frames.find((f) => f.id === contextMenu.frameId) ?? null
    : null;
  const plusThread = plusMenu ? threadByKey.get(plusMenu.threadKey) ?? null : null;
  const connectSourceThread = connectFromKey ? threadByKey.get(connectFromKey) ?? null : null;

  return (
    <div className="relative flex h-full min-h-0 flex-1 flex-col overflow-hidden bg-background text-foreground select-none">
      {/* Top Floating Toolbar */}
      <header className="z-20 flex flex-wrap items-center gap-1.5 border-b border-border/50 bg-sidebar/90 px-3 py-2 backdrop-blur">
        <button
          type="button"
          onClick={closeSurface}
          className="inline-flex items-center gap-1 rounded-full border border-border/60 bg-background/70 px-2.5 py-1 text-[11px] font-medium text-foreground/85 hover:bg-accent"
          title="Back to Chat (Esc)"
        >
          <ArrowLeftIcon className="size-3.5" />
          <span>Canvas</span>
        </button>

        {/* Scope selector */}
        <div className="inline-flex items-center rounded-full border border-border/60 bg-background/60 p-0.5 text-[11px]">
          {(
            [
              ["live", "Live"],
              ["24h", "24h"],
              ["7d", "7d"],
              ["all", "All"],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => updatePersisted((prev) => ({ ...prev, scope: id }))}
              className={cn(
                "rounded-full px-2.5 py-0.5 font-medium transition-colors",
                persisted.scope === id
                  ? "bg-foreground/12 text-foreground"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              {id === "live" ? (
                <span className="inline-flex items-center gap-1">
                  <span
                    className={cn(
                      "size-1.5 rounded-full",
                      workingCount > 0 ? "bg-emerald-400" : "bg-muted-foreground/50",
                    )}
                  />
                  {label}
                </span>
              ) : (
                label
              )}
            </button>
          ))}
        </div>

        {/* Layout mode selector */}
        <div className="inline-flex items-center rounded-full border border-border/60 bg-background/60 p-0.5 text-[11px]">
          {(
            [
              ["groups", "Groups"],
              ["projects", "Projects"],
              ["machines", "Machines"],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => {
                updatePersisted((prev) => ({ ...prev, mode: id }));
                hasAutoFittedRef.current = false;
              }}
              className={cn(
                "rounded-full px-2.5 py-0.5 font-medium transition-colors",
                persisted.mode === id
                  ? "bg-foreground/12 text-foreground"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              {label}
            </button>
          ))}
        </div>

        {/* Machine filter */}
        <select
          value={envFilter}
          onChange={(e) => setEnvFilter(e.target.value)}
          className="h-7 rounded-full border border-border/60 bg-background/70 px-2.5 text-[11px] text-foreground outline-none hover:border-border"
          aria-label="Filter by machine"
        >
          <option value="all">All machines ({environments.length})</option>
          {environments.map((env) => (
            <option key={env.id} value={env.id}>
              {env.connected ? "● " : "○ "}
              {env.label}
            </option>
          ))}
        </select>

        {/* + New thread primary button */}
        <div className="relative">
          <button
            type="button"
            onClick={() => {
              setNewThreadMenuOpen((v) => !v);
              setMachinesOpen(false);
            }}
            className="inline-flex items-center gap-1 rounded-full bg-primary px-3 py-1 text-[11px] font-semibold text-primary-foreground shadow-xs hover:opacity-92"
            title="Create new thread on canvas with full composer (n)"
          >
            <PlusIcon className="size-3.5" />
            <span>New thread</span>
          </button>

          {newThreadMenuOpen ? (
            <div
              data-canvas-interactive
              className="absolute left-0 top-9 z-40 w-80 rounded-xl border border-border bg-popover p-2.5 shadow-2xl"
            >
              <div className="mb-2 flex items-center justify-between">
                <span className="text-[11px] font-semibold text-foreground">
                  New thread in Quick View
                </span>
                <button
                  type="button"
                  onClick={() => setNewThreadMenuOpen(false)}
                  className="rounded p-0.5 text-muted-foreground hover:bg-accent hover:text-foreground"
                >
                  <XIcon className="size-3.5" />
                </button>
              </div>
              <div className="mb-2 flex items-center gap-1.5">
                <LayersIcon className="size-3.5 text-muted-foreground" />
                <select
                  value={newThreadGroupId}
                  onChange={(e) => setNewThreadGroupId(e.target.value)}
                  className="h-7 flex-1 rounded-md border border-border bg-background px-2 text-[11px] text-foreground outline-none"
                >
                  <option value="">No group (assign later)</option>
                  {groups.map((g) => (
                    <option key={g.id} value={g.id}>
                      Group: {g.name}
                    </option>
                  ))}
                </select>
              </div>
              <input
                type="text"
                value={newThreadFilter}
                onChange={(e) => setNewThreadFilter(e.target.value)}
                placeholder="Filter machine or project…"
                autoFocus
                className="mb-2 h-7 w-full rounded-md border border-border bg-background px-2 text-[11px] text-foreground placeholder:text-muted-foreground outline-none focus:border-ring"
              />
              <div className="max-h-64 space-y-2 overflow-y-auto pr-0.5">
                {filteredProjectsByEnv.length === 0 ? (
                  <p className="px-2 py-3 text-center text-[11px] text-muted-foreground">
                    No matching projects found.
                  </p>
                ) : (
                  filteredProjectsByEnv.map((env) => (
                    <div key={env.environmentId}>
                      <div className="mb-1 flex items-center gap-1.5 px-1.5 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                        <span
                          className={cn(
                            "size-1.5 rounded-full",
                            env.connected ? "bg-emerald-400" : "bg-muted-foreground/40",
                          )}
                        />
                        <span>{env.label}</span>
                      </div>
                      <div className="space-y-0.5">
                        {env.projects.map((p) => (
                          <button
                            key={`${env.environmentId}:${p.id}`}
                            type="button"
                            onClick={() =>
                              void launchDraftInQuickView({
                                environmentId: env.environmentId,
                                projectId: p.id,
                                environmentLabel: env.label,
                                projectName: p.title,
                                groupId: newThreadGroupId || null,
                              })
                            }
                            className="flex w-full items-center justify-between gap-2 rounded-md px-2 py-1.5 text-left text-[11.5px] hover:bg-accent"
                          >
                            <span className="flex min-w-0 items-center gap-1.5">
                              <FolderIcon className="size-3.5 shrink-0 text-muted-foreground" />
                              <span className="truncate font-medium">{p.title}</span>
                            </span>
                            <ArrowUpRightIcon className="size-3 shrink-0 text-muted-foreground" />
                          </button>
                        ))}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          ) : null}
        </div>

        {/* Canvas utilities */}
        <button
          type="button"
          onClick={() => addStickyNote()}
          className="inline-flex items-center gap-1 rounded-full border border-border/60 bg-background/60 px-2.5 py-1 text-[11px] font-medium text-muted-foreground hover:bg-accent hover:text-foreground"
          title="Add sticky note to canvas"
        >
          <StickyNoteIcon className="size-3" />
          <span className="hidden md:inline">Note</span>
        </button>

        <div className="relative">
          <button
            type="button"
            onClick={() => {
              setMachinesOpen((v) => !v);
              setNewThreadMenuOpen(false);
            }}
            className={cn(
              "inline-flex items-center gap-1 rounded-full border border-border/60 bg-background/60 px-2.5 py-1 text-[11px] font-medium transition-colors",
              machinesOpen
                ? "bg-foreground/12 text-foreground"
                : "text-muted-foreground hover:bg-accent hover:text-foreground",
            )}
            title="Compare connected machines"
          >
            <MonitorIcon className="size-3" />
            <span className="hidden md:inline">Machines</span>
            <span className="text-[10px] opacity-75">
              {onlineCount}/{environments.length}
            </span>
          </button>
          {machinesOpen ? (
            <div
              data-canvas-interactive
              className="absolute left-0 top-9 z-40 w-72 rounded-xl border border-border bg-popover p-2.5 shadow-2xl"
            >
              <div className="mb-2 flex items-center justify-between text-[11px] font-semibold">
                <span>Connected Machines</span>
                <button
                  type="button"
                  onClick={() => setMachinesOpen(false)}
                  className="rounded p-0.5 text-muted-foreground hover:bg-accent"
                >
                  <XIcon className="size-3.5" />
                </button>
              </div>
              <div className="space-y-1">
                {environments.map((env) => {
                  const envThreads = allThreads.filter(
                    (t) => t.environmentId === env.id && t.status !== "archived",
                  );
                  const envWorking = envThreads.filter((t) => t.status === "working").length;
                  return (
                    <button
                      key={env.id}
                      type="button"
                      onClick={() => {
                        setEnvFilter(envFilter === env.id ? "all" : env.id);
                        setMachinesOpen(false);
                      }}
                      className={cn(
                        "flex w-full items-center justify-between rounded-lg border px-2.5 py-1.5 text-left text-[11px] transition-colors",
                        envFilter === env.id
                          ? "border-primary/50 bg-primary/10"
                          : "border-border/50 hover:bg-accent",
                      )}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 font-medium">
                          <span
                            className={cn(
                              "size-1.5 rounded-full",
                              env.connected ? "bg-emerald-400" : "bg-muted-foreground/40",
                            )}
                          />
                          <span className="truncate">{env.label}</span>
                          {env.isPrimary ? (
                            <span className="rounded bg-secondary px-1 py-0 text-[9px] text-muted-foreground">
                              local
                            </span>
                          ) : null}
                        </div>
                        <div className="truncate text-[10px] text-muted-foreground">
                          {envWorking} working · {envThreads.length} threads
                        </div>
                      </div>
                      <span className="text-[10px] text-muted-foreground">
                        {envFilter === env.id ? "Filtered" : "Filter"}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          ) : null}
        </div>

        <button
          type="button"
          onClick={() => setHintMode((v) => !v)}
          className={cn(
            "inline-flex items-center gap-1 rounded-full border border-border/60 bg-background/60 px-2.5 py-1 text-[11px] font-medium transition-colors",
            hintMode
              ? "border-primary/60 bg-primary/15 text-primary"
              : "text-muted-foreground hover:bg-accent hover:text-foreground",
          )}
          title="Toggle keyboard jump hints (g)"
        >
          <KeyboardIcon className="size-3" />
          <span className="hidden lg:inline">Jump (g)</span>
        </button>

        {/* Search input */}
        <div className="relative ml-auto flex items-center">
          <SearchIcon className="pointer-events-none absolute left-2.5 size-3 text-muted-foreground" />
          <input
            ref={searchInputRef}
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && layout.nodes[0]) {
                e.preventDefault();
                setFocusedKey(layout.nodes[0].thread.key);
                centerOnNode(layout.nodes[0].thread.key);
                e.currentTarget.blur();
              } else if (e.key === "Escape") {
                setSearchQuery("");
                e.currentTarget.blur();
              }
            }}
            placeholder="Find thread… (/)"
            className="h-7 w-40 sm:w-52 rounded-full border border-border/60 bg-background/70 pl-7 pr-6 text-[11px] text-foreground placeholder:text-muted-foreground outline-none focus:border-ring"
          />
          {searchQuery ? (
            <button
              type="button"
              onClick={() => setSearchQuery("")}
              className="absolute right-2 text-muted-foreground hover:text-foreground"
            >
              <XIcon className="size-3" />
            </button>
          ) : null}
        </div>
      </header>

      {/* Connect Mode Banner */}
      {connectFromKey && connectSourceThread ? (
        <div className="z-20 flex flex-wrap items-center justify-between gap-2 border-b border-violet-500/40 bg-violet-500/12 px-4 py-1.5 text-[11.5px] text-foreground">
          <div className="flex items-center gap-2">
            <Link2Icon className="size-3.5 text-violet-400" />
            <span>
              Linking from <strong>{connectSourceThread.title}</strong> — click any target card or
              press its jump hint key
            </span>
          </div>
          <div className="flex items-center gap-2">
            <input
              type="text"
              value={connectLabel}
              onChange={(e) => setConnectLabel(e.target.value)}
              placeholder="Optional edge label (e.g. blocks, ui)…"
              className="h-6 w-48 rounded-md border border-border bg-background/90 px-2 text-[11px] outline-none focus:border-violet-400"
            />
            <button
              type="button"
              onClick={() => {
                setConnectFromKey(null);
                setConnectLabel("");
                setHintMode(false);
              }}
              className="rounded-md border border-border px-2 py-0.5 text-[11px] hover:bg-accent"
            >
              Cancel (Esc)
            </button>
          </div>
        </div>
      ) : null}

      {/* Infinite Canvas Stage */}
      <div
        ref={stageRef}
        onPointerDown={onStagePointerDown}
        onPointerMove={onStagePointerMove}
        onPointerUp={onStagePointerUp}
        onWheel={onStageWheel}
        onContextMenu={(e) => {
          const target = e.target as HTMLElement;
          if (target.closest("[data-canvas-card]") || target.closest("[data-canvas-frame]")) {
            return;
          }
          stageContextMenu(e, "canvas");
        }}
        className="relative flex-1 cursor-grab overflow-hidden active:cursor-grabbing"
        style={{
          backgroundImage:
            "radial-gradient(color-mix(in srgb, var(--foreground) 11%, transparent) 1px, transparent 1px)",
          backgroundSize: `${Math.max(12, 22 * camera.zoom)}px ${Math.max(12, 22 * camera.zoom)}px`,
          backgroundPosition: `${camera.x}px ${camera.y}px`,
        }}
      >
        {/* Transformed World Container */}
        <div
          className="absolute left-0 top-0 origin-top-left"
          style={{
            transform: `translate3d(${camera.x}px, ${camera.y}px, 0) scale(${camera.zoom})`,
          }}
        >
          {/* Frames Layer */}
          {layout.frames.map((frame) => (
            <div
              key={frame.id}
              data-canvas-frame={frame.id}
              onContextMenu={(e) => stageContextMenu(e, "frame", { frameId: frame.id })}
              className="absolute rounded-2xl border border-dashed transition-colors"
              style={{
                left: frame.rect.x,
                top: frame.rect.y,
                width: frame.rect.w,
                height: frame.rect.h,
                borderColor: `color-mix(in srgb, ${frame.color} 42%, transparent)`,
                backgroundColor: `color-mix(in srgb, ${frame.color} 5%, transparent)`,
              }}
            >
              <div
                data-canvas-interactive
                className="flex h-11 items-center justify-between gap-2 px-3.5"
              >
                <button
                  type="button"
                  onClick={() => toggleFrameCollapsed(frame.id)}
                  className="inline-flex min-w-0 items-center gap-1.5 text-left text-[12px] font-semibold"
                  style={{ color: frame.color }}
                >
                  {frame.collapsed ? (
                    <ChevronRightIcon className="size-3.5 shrink-0" />
                  ) : (
                    <ChevronDownIcon className="size-3.5 shrink-0" />
                  )}
                  <span
                    className="size-2 shrink-0 rounded-full"
                    style={{ backgroundColor: frame.color }}
                  />
                  <span className="truncate">{frame.title}</span>
                  {frame.subtitle ? (
                    <span className="truncate text-[10.5px] font-normal text-muted-foreground">
                      · {frame.subtitle}
                    </span>
                  ) : null}
                </button>
                <button
                  type="button"
                  onClick={() => launchFromFrame(frame)}
                  className="inline-flex shrink-0 items-center gap-1 rounded-full border border-border/60 bg-background/75 px-2 py-0.5 text-[10px] font-medium text-muted-foreground hover:border-border hover:text-foreground"
                  title={`New thread in ${frame.title}`}
                >
                  <PlusIcon className="size-3" />
                  New
                </button>
              </div>
            </div>
          ))}

          {/* SVG Edges Layer */}
          <svg
            className="pointer-events-none absolute left-0 top-0 overflow-visible"
            width={1}
            height={1}
          >
            {layout.edges.map((edge) => {
              const from = layout.nodeByKey.get(edge.fromKey);
              const to = layout.nodeByKey.get(edge.toKey);
              if (!from || !to) return null;
              const { path, midX, midY } = computeEdgePath(from.rect, to.rect);
              const isHighlighted =
                focusedKey === edge.fromKey ||
                focusedKey === edge.toKey ||
                selectedEdgeId === edge.id;
              const stroke =
                edge.kind === "remote"
                  ? "#f59e0b"
                  : edge.kind === "branch"
                    ? "#38bdf8"
                    : edge.kind === "conceptual"
                      ? "#a78bfa"
                      : "currentColor";
              const dashArray =
                edge.kind === "remote"
                  ? "6 4"
                  : edge.kind === "conceptual"
                    ? "3 4"
                    : undefined;
              return (
                <g key={edge.id}>
                  {/* Invisible wider hit target for clickable removable edges */}
                  {edge.removableLinkId ? (
                    <path
                      d={path}
                      fill="none"
                      stroke="transparent"
                      strokeWidth={14}
                      className="pointer-events-auto cursor-pointer"
                      onClick={(ev) => {
                        ev.stopPropagation();
                        setSelectedEdgeId(selectedEdgeId === edge.id ? null : edge.id);
                      }}
                    />
                  ) : null}
                  <path
                    d={path}
                    fill="none"
                    stroke={stroke}
                    strokeWidth={isHighlighted ? 2.4 : 1.7}
                    strokeDasharray={dashArray}
                    opacity={
                      edge.kind === "native"
                        ? isHighlighted
                          ? 0.65
                          : 0.32
                        : isHighlighted
                          ? 1
                          : 0.72
                    }
                  />
                  {edge.label ? (
                    <g transform={`translate(${midX}, ${midY})`}>
                      <rect
                        x={-Math.max(30, edge.label.length * 3.4 + 8)}
                        y={-9}
                        width={Math.max(60, edge.label.length * 6.8 + 16)}
                        height={18}
                        rx={9}
                        fill="var(--popover)"
                        stroke={stroke}
                        strokeOpacity={0.45}
                        strokeWidth={1}
                      />
                      <text
                        textAnchor="middle"
                        dominantBaseline="central"
                        fontSize={9.5}
                        fill={stroke}
                        className="font-mono"
                      >
                        {edge.label}
                      </text>
                    </g>
                  ) : null}
                </g>
              );
            })}
          </svg>

          {/* Thread Cards Layer */}
          {layout.nodes.map((node) => {
            const { thread, rect, pinned } = node;
            const isFocused = focusedKey === thread.key;
            const isConnectSource = connectFromKey === thread.key;
            const grpId = groupOfThread.get(thread.key);
            const grp = grpId ? groups.find((g) => g.id === grpId) : null;
            const linkCount = linkedCountByKey.get(thread.key) ?? 0;
            const hint = keyToHint.get(thread.key);
            const providerEntry =
              thread.providerInstanceId
                ? providerEntriesByEnv
                    .get(thread.environmentId as EnvironmentId)
                    ?.get(thread.providerInstanceId as never) ?? null
                : null;

            return (
              <div
                key={thread.key}
                data-canvas-card={thread.key}
                data-canvas-interactive
                onPointerDown={(e) => {
                  if (e.button !== 0) return;
                  if ((e.target as HTMLElement).closest("button")) return;
                  e.stopPropagation();
                  setFocusedKey(thread.key);
                  dragRef.current = {
                    kind: "node",
                    threadKey: thread.key,
                    startX: e.clientX,
                    startY: e.clientY,
                    origX: rect.x,
                    origY: rect.y,
                    moved: false,
                  };
                }}
                onClick={(e) => {
                  if ((e.target as HTMLElement).closest("button")) return;
                  e.stopPropagation();
                  if (dragRef.current?.kind === "node" && dragRef.current.moved) return;
                  if (connectFromKey) {
                    completeConnection(thread.key);
                    return;
                  }
                  setFocusedKey(thread.key);
                  openThreadInQuickView(thread);
                }}
                onContextMenu={(e) => stageContextMenu(e, "card", { threadKey: thread.key })}
                className={cn(
                  "group absolute flex flex-col justify-between rounded-xl border bg-popover/95 px-3 py-2.5 shadow-md transition-shadow cursor-pointer",
                  isFocused
                    ? "border-primary ring-2 ring-primary/30 shadow-lg"
                    : "border-border/80 hover:border-foreground/30",
                  isConnectSource && "border-violet-400 ring-2 ring-violet-400/40",
                  connectFromKey &&
                    !isConnectSource &&
                    "hover:border-violet-400 hover:ring-2 hover:ring-violet-400/35",
                )}
                style={{
                  left: rect.x,
                  top: rect.y,
                  width: rect.w,
                  height: rect.h,
                }}
              >
                {/* Top row: Hint badge + Status + Title + Quick actions */}
                <div className="flex items-start gap-1.5">
                  {(hintMode || Boolean(connectFromKey)) && hint ? (
                    <span className="mt-0.5 inline-flex h-4 min-w-4 items-center justify-center rounded border border-primary/70 bg-primary/15 px-1 font-mono text-[9.5px] font-bold text-primary">
                      {hint}
                    </span>
                  ) : null}
                  <span
                    className={cn(
                      "mt-1.5 size-2 shrink-0 rounded-full",
                      thread.hasPendingApproval
                        ? "bg-amber-400"
                        : thread.status === "working"
                          ? "animate-pulse bg-emerald-400"
                          : thread.status === "settled"
                            ? "bg-muted-foreground/35"
                            : "bg-muted-foreground/70",
                    )}
                    title={
                      thread.hasPendingApproval
                        ? "Needs input / approval"
                        : thread.status
                    }
                  />
                  <div className="min-w-0 flex-1">
                    <div className="line-clamp-2 text-[12px] font-semibold leading-snug text-foreground">
                      {thread.title}
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-0.5 opacity-0 transition-opacity group-hover:opacity-100">
                    {pinned ? (
                      <button
                        type="button"
                        onClick={(ev) => {
                          ev.stopPropagation();
                          unpinThreadSpot(thread.key);
                        }}
                        className="rounded p-0.5 text-primary hover:bg-accent"
                        title="Unpin position"
                      >
                        <PinOffIcon className="size-3" />
                      </button>
                    ) : null}
                    <button
                      type="button"
                      onClick={(ev) => {
                        ev.stopPropagation();
                        openThreadFull(thread);
                      }}
                      className="rounded p-0.5 text-muted-foreground hover:bg-accent hover:text-foreground"
                      title="Open full thread (o)"
                    >
                      <ArrowUpRightIcon className="size-3.5" />
                    </button>
                  </div>
                </div>

                {/* Bottom metadata row */}
                <div className="flex items-center justify-between gap-1.5 text-[10px] text-muted-foreground">
                  <div className="flex min-w-0 items-center gap-1.5">
                    {providerEntry ? (
                      <span className="inline-flex size-4 shrink-0 items-center justify-center">
                        <ProviderInstanceIcon
                          driverKind={providerEntry.driverKind}
                          displayName={providerEntry.displayName}
                          accentColor={providerEntry.accentColor}
                          acpRegistryAgentId={providerEntry.acpRegistryAgentId}
                          acpRegistryIconUrl={providerEntry.acpRegistryIconUrl}
                          className="size-3.5"
                        />
                      </span>
                    ) : (
                      <BotIcon className="size-3 shrink-0 opacity-70" />
                    )}
                    <span className="truncate rounded bg-secondary/80 px-1.5 py-0.5 font-mono text-[9.5px] text-foreground/85">
                      {thread.environmentLabel}
                    </span>
                    <span className="truncate">{thread.projectName}</span>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    {grp ? (
                      <span
                        className="size-2 rounded-full"
                        style={{ backgroundColor: grp.color }}
                        title={`Group: ${grp.name}`}
                      />
                    ) : null}
                    {linkCount > 0 ? (
                      <span
                        className="inline-flex items-center gap-0.5 rounded bg-violet-500/15 px-1 py-0 text-[9.5px] text-violet-300"
                        title={`${linkCount} linked threads (Tab to jump)`}
                      >
                        <Link2Icon className="size-2.5" />
                        {linkCount}
                      </span>
                    ) : null}
                    {thread.branch ? (
                      <GitBranchIcon className="size-2.5 opacity-60" />
                    ) : null}
                    <span className="font-mono text-[9.5px] opacity-75">
                      {formatRelativeShort(thread.updatedAtMs)}
                    </span>
                  </div>
                </div>

                {/* + Spoke / Conceptual Link Handle on right edge */}
                <button
                  type="button"
                  onClick={(ev) => {
                    ev.stopPropagation();
                    setFocusedKey(thread.key);
                    setContextMenu(null);
                    setPlusMenu({
                      threadKey: thread.key,
                      clientX: ev.clientX,
                      clientY: ev.clientY,
                    });
                  }}
                  className={cn(
                    "absolute -right-3 top-1/2 z-10 flex size-6 -translate-y-1/2 items-center justify-center rounded-full border border-sky-400/80 bg-card text-sky-400 shadow-md transition-all hover:scale-110 hover:bg-sky-400 hover:text-slate-950",
                    isFocused || plusMenu?.threadKey === thread.key
                      ? "opacity-100"
                      : "opacity-0 group-hover:opacity-100",
                  )}
                  title="Branch or link thread (+ / b)"
                >
                  <PlusIcon className="size-3.5" />
                </button>
              </div>
            );
          })}

          {/* Sticky Notes Layer */}
          {persisted.notes.map((note) => (
            <div
              key={note.id}
              data-canvas-interactive
              className="absolute flex flex-col rounded-xl border border-amber-400/35 bg-amber-500/10 shadow-lg backdrop-blur-sm"
              style={{ left: note.x, top: note.y, width: note.w, height: note.h }}
            >
              <div
                onPointerDown={(e) => {
                  if ((e.target as HTMLElement).closest("button,input")) return;
                  e.stopPropagation();
                  dragRef.current = {
                    kind: "note",
                    id: note.id,
                    startX: e.clientX,
                    startY: e.clientY,
                    origX: note.x,
                    origY: note.y,
                  };
                }}
                className="flex cursor-move items-center justify-between border-b border-amber-400/20 px-2.5 py-1.5"
              >
                <input
                  type="text"
                  value={note.title}
                  onChange={(e) =>
                    updatePersisted((prev) => ({
                      ...prev,
                      notes: prev.notes.map((n) =>
                        n.id === note.id ? { ...n, title: e.target.value } : n,
                      ),
                    }))
                  }
                  className="w-full bg-transparent text-[11px] font-semibold text-amber-200 outline-none"
                />
                <button
                  type="button"
                  onClick={() =>
                    updatePersisted((prev) => ({
                      ...prev,
                      notes: prev.notes.filter((n) => n.id !== note.id),
                    }))
                  }
                  className="rounded p-0.5 text-amber-200/70 hover:bg-amber-400/20 hover:text-amber-100"
                  title="Delete note"
                >
                  <Trash2Icon className="size-3" />
                </button>
              </div>
              <textarea
                value={note.text}
                onChange={(e) =>
                  updatePersisted((prev) => ({
                    ...prev,
                    notes: prev.notes.map((n) =>
                      n.id === note.id ? { ...n, text: e.target.value } : n,
                    ),
                  }))
                }
                placeholder="Scratchpad notes…"
                className="flex-1 resize-none bg-transparent p-2.5 text-[11.5px] text-foreground placeholder:text-muted-foreground/60 outline-none select-text"
              />
            </div>
          ))}

          {/* Web Previews Layer */}
          {persisted.previews.map((preview) => (
            <div
              key={preview.id}
              data-canvas-interactive
              className="absolute flex flex-col overflow-hidden rounded-xl border border-border bg-popover shadow-xl"
              style={{ left: preview.x, top: preview.y, width: preview.w, height: preview.h }}
            >
              <div
                onPointerDown={(e) => {
                  if ((e.target as HTMLElement).closest("button,input")) return;
                  e.stopPropagation();
                  dragRef.current = {
                    kind: "preview",
                    id: preview.id,
                    startX: e.clientX,
                    startY: e.clientY,
                    origX: preview.x,
                    origY: preview.y,
                  };
                }}
                className="flex cursor-move items-center gap-1.5 border-b border-border bg-sidebar px-2.5 py-1.5"
              >
                <GlobeIcon className="size-3.5 shrink-0 text-muted-foreground" />
                <input
                  type="text"
                  value={preview.url}
                  onChange={(e) =>
                    updatePersisted((prev) => ({
                      ...prev,
                      previews: prev.previews.map((p) =>
                        p.id === preview.id ? { ...p, url: e.target.value } : p,
                      ),
                    }))
                  }
                  className="min-w-0 flex-1 rounded border border-border/60 bg-background px-2 py-0.5 font-mono text-[10.5px] text-foreground outline-none"
                />
                <button
                  type="button"
                  onClick={() =>
                    updatePersisted((prev) => ({
                      ...prev,
                      previews: prev.previews.filter((p) => p.id !== preview.id),
                    }))
                  }
                  className="rounded p-0.5 text-muted-foreground hover:bg-accent hover:text-foreground"
                  title="Close preview"
                >
                  <XIcon className="size-3.5" />
                </button>
              </div>
              <iframe
                src={preview.url}
                title={preview.url}
                sandbox="allow-scripts allow-same-origin allow-forms"
                className="flex-1 bg-white"
              />
            </div>
          ))}
        </div>

        {/* Empty State */}
        {layout.nodes.length === 0 ? (
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-3 text-center">
            <p className="text-sm font-medium text-muted-foreground">
              {persisted.scope === "live"
                ? "No active threads right now"
                : "No matching threads on canvas"}
            </p>
            <div className="pointer-events-auto flex items-center gap-2">
              {persisted.scope === "live" ? (
                <button
                  type="button"
                  onClick={() => updatePersisted((prev) => ({ ...prev, scope: "24h" }))}
                  className="rounded-full border border-border bg-card px-3 py-1.5 text-xs font-medium hover:bg-accent"
                >
                  Show last 24 hours
                </button>
              ) : null}
              {defaultProjectTarget ? (
                <button
                  type="button"
                  onClick={() => void launchDraftInQuickView(defaultProjectTarget)}
                  className="inline-flex items-center gap-1 rounded-full bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground hover:opacity-92"
                >
                  <PlusIcon className="size-3.5" />
                  New thread
                </button>
              ) : null}
            </div>
          </div>
        ) : null}

        {/* Selected Removable Edge Pill */}
        {selectedEdge && selectedEdge.removableLinkId ? (
          <div
            data-canvas-interactive
            className="absolute left-1/2 top-4 z-30 flex -translate-x-1/2 items-center gap-2 rounded-full border border-violet-400/50 bg-popover px-3 py-1.5 text-[11px] shadow-xl"
          >
            <Link2Icon className="size-3.5 text-violet-400" />
            <span>
              {threadByKey.get(selectedEdge.fromKey)?.title ?? "Thread"} →{" "}
              {threadByKey.get(selectedEdge.toKey)?.title ?? "Thread"}
            </span>
            <button
              type="button"
              onClick={() => {
                removeThreadLink(selectedEdge.removableLinkId!);
                setSelectedEdgeId(null);
              }}
              className="inline-flex items-center gap-1 rounded-full bg-destructive/20 px-2 py-0.5 text-[10.5px] font-medium text-destructive hover:bg-destructive/30"
            >
              <Unlink2Icon className="size-3" />
              Remove link
            </button>
            <button
              type="button"
              onClick={() => setSelectedEdgeId(null)}
              className="text-muted-foreground hover:text-foreground"
            >
              <XIcon className="size-3" />
            </button>
          </div>
        ) : null}

        {/* Bottom-Left Status + Off-Canvas Shelf */}
        <div
          data-canvas-interactive
          className="absolute bottom-3 left-3 z-20 flex max-w-[68%] flex-col items-start gap-2"
        >
          {shelfThreads.length > 0 ? (
            <div className="flex max-w-full flex-col rounded-xl border border-border/70 bg-popover/92 shadow-lg backdrop-blur">
              <button
                type="button"
                onClick={() => setShelfCollapsed((v) => !v)}
                className="flex items-center gap-1.5 px-2.5 py-1 text-[10.5px] font-medium text-muted-foreground hover:text-foreground"
              >
                {shelfCollapsed ? (
                  <ChevronRightIcon className="size-3" />
                ) : (
                  <ChevronDownIcon className="size-3" />
                )}
                <span>Off-canvas shelf ({shelfThreads.length})</span>
              </button>
              {!shelfCollapsed ? (
                <div className="flex max-w-full items-center gap-1.5 overflow-x-auto px-2.5 pb-2 [scrollbar-width:none]">
                  {shelfThreads.slice(0, 12).map((t) => (
                    <div
                      key={t.key}
                      className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-border/70 bg-card px-2 py-1 text-[11px]"
                    >
                      <button
                        type="button"
                        onClick={() => openThreadInQuickView(t)}
                        className="max-w-36 truncate font-medium hover:text-primary"
                        title={`Quick view: ${t.title}`}
                      >
                        {t.title}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const el = stageRef.current;
                          const pt: Point = el
                            ? {
                                x: (el.clientWidth / 2 - camera.x) / camera.zoom - CARD_W / 2,
                                y: (el.clientHeight / 2 - camera.y) / camera.zoom - CARD_H / 2,
                              }
                            : { x: 100, y: 100 };
                          pinThreadToSpot(t.key, pt);
                          setFocusedKey(t.key);
                        }}
                        className="rounded p-0.5 text-muted-foreground hover:bg-accent hover:text-foreground"
                        title="Pin onto canvas"
                      >
                        <PinIcon className="size-3" />
                      </button>
                    </div>
                  ))}
                </div>
              ) : null}
            </div>
          ) : null}

          <div className="flex flex-wrap items-center gap-2 rounded-full border border-border/70 bg-popover/90 px-3 py-1 text-[11px] text-muted-foreground shadow-md backdrop-blur">
            <span className="inline-flex items-center gap-1 font-medium text-foreground">
              <span
                className={cn(
                  "size-1.5 rounded-full",
                  workingCount > 0 ? "bg-emerald-400" : "bg-muted-foreground/50",
                )}
              />
              {workingCount} running
            </span>
            {needsInputThreads.length > 0 ? (
              <button
                type="button"
                onClick={() => {
                  const first = needsInputThreads[0];
                  if (first) {
                    setFocusedKey(first.key);
                    centerOnNode(first.key);
                    openThreadInQuickView(first);
                  }
                }}
                className="rounded-full bg-amber-500/20 px-2 py-0 text-[10.5px] font-semibold text-amber-400 hover:bg-amber-500/30"
              >
                {needsInputThreads.length} needs input
              </button>
            ) : null}
            <span>·</span>
            <span>
              {layout.nodes.length} cards · {layout.edges.length} links
            </span>
            <button
              type="button"
              onClick={() => setKbdHelpOpen((v) => !v)}
              className="ml-1 inline-flex items-center gap-1 rounded-full px-1.5 py-0 text-[10.5px] hover:bg-accent hover:text-foreground"
              title="Keyboard shortcuts (?)"
            >
              <KeyboardIcon className="size-3" />?
            </button>
          </div>
        </div>

        {/* Bottom-Right Zoom Controls */}
        <div
          data-canvas-interactive
          className="absolute bottom-3 right-3 z-20 inline-flex items-center gap-0.5 rounded-full border border-border/70 bg-popover/92 p-1 text-[11px] shadow-md backdrop-blur"
        >
          <button
            type="button"
            onClick={() => setCamera((p) => ({ ...p, zoom: Math.max(0.28, p.zoom / 1.15) }))}
            className="rounded-full p-1 text-muted-foreground hover:bg-accent hover:text-foreground"
            title="Zoom out (-)"
          >
            <MinusIcon className="size-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setCamera((p) => ({ ...p, zoom: 1 }))}
            className="min-w-11 rounded-full px-1.5 py-0.5 text-center font-mono text-[10.5px] text-foreground hover:bg-accent"
            title="Reset zoom (0)"
          >
            {Math.round(camera.zoom * 100)}%
          </button>
          <button
            type="button"
            onClick={() => setCamera((p) => ({ ...p, zoom: Math.min(2.2, p.zoom * 1.15) }))}
            className="rounded-full p-1 text-muted-foreground hover:bg-accent hover:text-foreground"
            title="Zoom in (=)"
          >
            <PlusIcon className="size-3.5" />
          </button>
          <span className="mx-0.5 h-3.5 w-px bg-border" />
          <button
            type="button"
            onClick={fitView}
            className="rounded-full p-1 text-muted-foreground hover:bg-accent hover:text-foreground"
            title="Fit graph (F)"
          >
            <Maximize2Icon className="size-3.5" />
          </button>
        </div>

        {/* Keyboard Help Popover */}
        {kbdHelpOpen ? (
          <div
            data-canvas-interactive
            className="absolute bottom-14 left-3 z-30 w-80 rounded-xl border border-border bg-popover p-3 text-[11px] shadow-2xl"
          >
            <div className="mb-2 flex items-center justify-between font-semibold">
              <span>Canvas Keyboard Navigation</span>
              <button
                type="button"
                onClick={() => setKbdHelpOpen(false)}
                className="rounded p-0.5 text-muted-foreground hover:bg-accent"
              >
                <XIcon className="size-3.5" />
              </button>
            </div>
            <div className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1.5 text-muted-foreground">
              <kbd className="rounded bg-secondary px-1.5 py-0.5 font-mono text-[10px] text-foreground">
                ←↑↓→ / hjkl
              </kbd>
              <span>Spatial jump to nearest card</span>
              <kbd className="rounded bg-secondary px-1.5 py-0.5 font-mono text-[10px] text-foreground">
                Tab / Shift+Tab
              </kbd>
              <span>Cycle linked threads (hub ↔ spokes)</span>
              <kbd className="rounded bg-secondary px-1.5 py-0.5 font-mono text-[10px] text-foreground">
                g → 1–9 / a–z
              </kbd>
              <span>Vimium-style instant card jump</span>
              <kbd className="rounded bg-secondary px-1.5 py-0.5 font-mono text-[10px] text-foreground">
                Enter / o
              </kbd>
              <span>Quick View / Open full thread</span>
              <kbd className="rounded bg-secondary px-1.5 py-0.5 font-mono text-[10px] text-foreground">
                n / + / b
              </kbd>
              <span>New thread / Branch linked thread</span>
              <kbd className="rounded bg-secondary px-1.5 py-0.5 font-mono text-[10px] text-foreground">
                c
              </kbd>
              <span>Connect conceptual link to another card</span>
              <kbd className="rounded bg-secondary px-1.5 py-0.5 font-mono text-[10px] text-foreground">
                / / f / 0
              </kbd>
              <span>Search / Fit all / 100% zoom</span>
            </div>
          </div>
        ) : null}
      </div>

      {/* Floating + Spoke Menu */}
      {plusMenu && plusThread ? (
        <div
          data-canvas-interactive
          className="fixed z-50 w-64 rounded-xl border border-sky-400/40 bg-popover p-1.5 shadow-2xl"
          style={{
            left: Math.min(window.innerWidth - 270, plusMenu.clientX + 8),
            top: Math.min(window.innerHeight - 230, plusMenu.clientY - 12),
          }}
        >
          <div className="truncate px-2 py-1 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
            From “{plusThread.title}”
          </div>
          <button
            type="button"
            onClick={() => branchFromThread(plusThread, true)}
            className="flex w-full flex-col rounded-lg px-2.5 py-1.5 text-left hover:bg-accent"
          >
            <span className="text-[11.5px] font-semibold text-foreground">
              + New linked thread (w/ context)
            </span>
            <span className="text-[10px] text-muted-foreground">
              Full composer · attaches &lt;t3_context&gt; chip
            </span>
          </button>
          <button
            type="button"
            onClick={() => branchFromThread(plusThread, false)}
            className="flex w-full flex-col rounded-lg px-2.5 py-1.5 text-left hover:bg-accent"
          >
            <span className="text-[11.5px] font-semibold text-foreground">
              + New linked thread (fresh)
            </span>
            <span className="text-[10px] text-muted-foreground">
              Inherits machine, project &amp; group
            </span>
          </button>
          <button
            type="button"
            onClick={() => {
              setPlusMenu(null);
              setConnectFromKey(plusThread.key);
              setHintMode(true);
            }}
            className="flex w-full flex-col rounded-lg px-2.5 py-1.5 text-left hover:bg-accent"
          >
            <span className="text-[11.5px] font-semibold text-violet-300">
              Link to existing thread… (c)
            </span>
            <span className="text-[10px] text-muted-foreground">
              Draw conceptual edge to any card
            </span>
          </button>
        </div>
      ) : null}

      {/* Floating Right-Click Context Menu */}
      {contextMenu ? (
        <div
          data-canvas-interactive
          className="fixed z-50 w-64 rounded-xl border border-border bg-popover p-1.5 shadow-2xl"
          style={{
            left: Math.min(window.innerWidth - 270, contextMenu.clientX),
            top: Math.min(window.innerHeight - 320, contextMenu.clientY),
          }}
        >
          {contextMenu.kind === "card" && contextThread ? (
            <>
              <div className="truncate px-2 py-1 text-[10px] font-semibold text-muted-foreground">
                {contextThread.title}
              </div>
              <button
                type="button"
                onClick={() => openThreadInQuickView(contextThread)}
                className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-[11.5px] hover:bg-accent"
              >
                <Maximize2Icon className="size-3.5 text-muted-foreground" />
                Open Quick View (Enter)
              </button>
              <button
                type="button"
                onClick={() => openThreadFull(contextThread)}
                className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-[11.5px] hover:bg-accent"
              >
                <ArrowUpRightIcon className="size-3.5 text-muted-foreground" />
                Open Full Thread (o)
              </button>
              <div className="my-1 h-px bg-border/60" />
              <button
                type="button"
                onClick={() => branchFromThread(contextThread, true)}
                className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-[11.5px] hover:bg-accent"
              >
                <PlusIcon className="size-3.5 text-sky-400" />
                New linked thread (w/ context)
              </button>
              <button
                type="button"
                onClick={() => branchFromThread(contextThread, false)}
                className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-[11.5px] hover:bg-accent"
              >
                <PlusIcon className="size-3.5 text-muted-foreground" />
                New linked thread (fresh)
              </button>
              <button
                type="button"
                onClick={() => {
                  setContextMenu(null);
                  setConnectFromKey(contextThread.key);
                  setHintMode(true);
                }}
                className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-[11.5px] hover:bg-accent"
              >
                <Link2Icon className="size-3.5 text-violet-400" />
                Link to existing thread… (c)
              </button>
              {activePinnedSpots[contextThread.key] ? (
                <button
                  type="button"
                  onClick={() => {
                    unpinThreadSpot(contextThread.key);
                    setContextMenu(null);
                  }}
                  className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-[11.5px] hover:bg-accent"
                >
                  <PinOffIcon className="size-3.5 text-muted-foreground" />
                  Reset pinned position
                </button>
              ) : null}
            </>
          ) : contextMenu.kind === "frame" && contextFrame ? (
            <>
              <div className="truncate px-2 py-1 text-[10px] font-semibold text-muted-foreground">
                {contextFrame.title}
              </div>
              <button
                type="button"
                onClick={() => {
                  setContextMenu(null);
                  launchFromFrame(contextFrame);
                }}
                className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-[11.5px] hover:bg-accent"
              >
                <PlusIcon className="size-3.5 text-primary" />
                New thread in {contextFrame.title}
              </button>
              <button
                type="button"
                onClick={() => {
                  toggleFrameCollapsed(contextFrame.id);
                  setContextMenu(null);
                }}
                className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-[11.5px] hover:bg-accent"
              >
                <ChevronDownIcon className="size-3.5 text-muted-foreground" />
                {contextFrame.collapsed ? "Expand frame" : "Collapse frame"}
              </button>
            </>
          ) : (
            <>
              <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                New thread here
              </div>
              <input
                type="text"
                value={ctxProjectFilter}
                onChange={(e) => setCtxProjectFilter(e.target.value)}
                placeholder="Filter machine / project…"
                autoFocus
                className="mb-1.5 h-7 w-full rounded-md border border-border bg-background px-2 text-[11px] outline-none focus:border-ring"
              />
              <div className="max-h-40 space-y-0.5 overflow-y-auto">
                {filteredProjectsByEnv.map((env) =>
                  env.projects.map((p) => (
                    <button
                      key={`${env.environmentId}:${p.id}`}
                      type="button"
                      onClick={() =>
                        void launchDraftInQuickView({
                          environmentId: env.environmentId,
                          projectId: p.id,
                          environmentLabel: env.label,
                          projectName: p.title,
                          spawnPoint: contextMenu.worldPoint,
                        })
                      }
                      className="flex w-full items-center justify-between gap-2 rounded-md px-2 py-1 text-left text-[11px] hover:bg-accent"
                    >
                      <span className="truncate font-medium">{p.title}</span>
                      <span className="shrink-0 font-mono text-[9.5px] text-muted-foreground">
                        {env.label}
                      </span>
                    </button>
                  )),
                )}
              </div>
              <div className="my-1.5 h-px bg-border/60" />
              <button
                type="button"
                onClick={() => addStickyNote(contextMenu.worldPoint)}
                className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-[11.5px] hover:bg-accent"
              >
                <StickyNoteIcon className="size-3.5 text-amber-400" />
                Add sticky note
              </button>
              <button
                type="button"
                onClick={() => addWebPreview(contextMenu.worldPoint)}
                className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-[11.5px] hover:bg-accent"
              >
                <GlobeIcon className="size-3.5 text-sky-400" />
                Add web preview
              </button>
              <button
                type="button"
                onClick={() => {
                  setContextMenu(null);
                  fitView();
                }}
                className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-[11.5px] hover:bg-accent"
              >
                <Maximize2Icon className="size-3.5 text-muted-foreground" />
                Fit canvas (F)
              </button>
            </>
          )}
        </div>
      ) : null}

      {/* Little Arc-style Quick View Overlay hosting T3's REAL Chat / Draft Composer */}
      {quickView ? (
        <div
          className="fixed inset-0 z-40 flex items-center justify-center bg-black/55 p-4 backdrop-blur-[2px]"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setQuickView(null);
          }}
        >
          <section
            aria-label="Quick view"
            className="flex h-[88vh] w-[min(1120px,92vw)] flex-col overflow-hidden rounded-2xl border border-border bg-background shadow-2xl"
          >
            {/* Quick View Top Bar */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/60 bg-sidebar px-3.5 py-2">
              <div className="flex min-w-0 items-center gap-2">
                <span className="size-2 shrink-0 rounded-full bg-primary" />
                <strong className="truncate text-[12.5px] font-semibold text-foreground">
                  {quickView.title}
                </strong>
                <span className="hidden truncate text-[11px] text-muted-foreground sm:inline">
                  {quickView.subtitle}
                </span>
                {quickView.sourceThreadTitle ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-sky-500/15 px-2 py-0.5 text-[10px] font-medium text-sky-400">
                    <Link2Icon className="size-2.5" />
                    Linked: {quickView.sourceThreadTitle}
                  </span>
                ) : null}
              </div>

              <div className="flex items-center gap-2">
                {/* Group Picker right in Quick View */}
                <select
                  value={quickView.groupId ?? ""}
                  onChange={(e) => {
                    const nextGid = e.target.value || null;
                    setQuickView((prev) => (prev ? { ...prev, groupId: nextGid } : prev));
                    if (quickView.mode === "thread" && quickView.threadKey) {
                      assignThreadToGroup(quickView.threadKey, nextGid);
                    }
                  }}
                  className="h-7 rounded-full border border-border/70 bg-background px-2.5 text-[11px] text-foreground outline-none hover:border-border"
                  title="Assign thread to Group"
                >
                  <option value="">Group: None</option>
                  {groups.map((g) => (
                    <option key={g.id} value={g.id}>
                      Group: {g.name}
                    </option>
                  ))}
                </select>

                <button
                  type="button"
                  onClick={() => {
                    setQuickView(null);
                    closeSurface();
                  }}
                  className="inline-flex items-center gap-1 rounded-full border border-border/70 bg-background px-2.5 py-1 text-[11px] font-medium text-foreground hover:bg-accent"
                  title="Keep open as full-screen thread"
                >
                  <ArrowUpRightIcon className="size-3.5" />
                  Open full
                </button>
                <button
                  type="button"
                  onClick={() => setQuickView(null)}
                  className="rounded-full p-1 text-muted-foreground hover:bg-accent hover:text-foreground"
                  title="Close Quick View"
                >
                  <XIcon className="size-4" />
                </button>
              </div>
            </div>

            {/* Real T3 Code Chat / Draft Composer Surface */}
            <div className="relative flex min-h-0 flex-1 flex-col overflow-hidden select-text">
              {children}
            </div>
          </section>
        </div>
      ) : null}
    </div>
  );
}
