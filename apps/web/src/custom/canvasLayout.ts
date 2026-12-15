import type {
  CustomEnvironmentItem,
  CustomGroup,
  CustomLabel,
  CustomThreadItem,
  CustomThreadLink,
} from "./types";

export type CanvasLayoutMode = "groups" | "projects" | "machines" | "status" | "labels" | "flat";
export type CanvasArrangement = "auto" | "columns" | "grid" | "radial" | "timeline";
export type CanvasSortOrder = "recent" | "status" | "alpha";
export type CanvasScope = "live" | "24h" | "7d" | "all";
export type CanvasMapSpread = "compact" | "islands";

export const CARD_W = 264;
export const CARD_H = 104;
export const CARD_GAP_X = 64;
export const CARD_GAP_Y = 22;
export const CARD_GRID_GAP_X = 24;
export const FRAME_PAD_X = 24;
export const FRAME_PAD_TOP = 54;
export const FRAME_PAD_BOTTOM = 24;
export const GRID_SNAP_PX = 22;
export const FRAME_GAP_X = 48;
export const FRAME_GAP_Y = 44;
export const ISLAND_GAP_X = 220;
export const ISLAND_GAP_Y = 180;
export const SUBSCRIPTIONS_FRAME_ID = "sys:subscriptions";

export interface Point {
  x: number;
  y: number;
}

export interface PinnedSpot extends Point {
  /** Frame this card belongs to when pinned, so custom positions travel with their frame. */
  frameId?: string;
  /** Offset relative to frame content origin (frame.x + FRAME_PAD_X, frame.y + FRAME_PAD_TOP). */
  relX?: number;
  relY?: number;
}

export interface SnapGuide {
  axis: "x" | "y";
  pos: number;
  from: number;
  to: number;
}

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface CanvasNoteTask {
  id: string;
  text: string;
  done: boolean;
}

export interface CanvasStickyNote {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  title: string;
  text: string;
  /** When set, this note is attached to a thread card and (x, y) is an offset relative to that card. */
  ownerKey?: string;
  /** Interactive checklist items inside the note (t3-grid parity). */
  tasks?: CanvasNoteTask[];
  /** Base64 resized screenshot attachments (max 1400px long edge). */
  photos?: string[];
}

export interface CanvasWebPreview {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  url: string;
  /** When set, attached to a thread card and (x, y) is an offset relative to that card. */
  ownerKey?: string;
}

export interface CanvasTerminalTile {
  id: string;
  environmentId: string;
  cwd: string;
  label: string;
  threadId: string;
  terminalId: string;
  /** When set ("Terminal here"), attached to a thread card and (x, y) is an offset relative to that card. */
  ownerKey?: string;
  x: number;
  y: number;
  w: number;
  h: number;
}

export type CanvasPinnedPanelKind = "session" | "git" | "browser" | "device";

export interface CanvasPinnedPanel {
  id: string;
  kind: CanvasPinnedPanelKind;
  ownerKey: string;
  /** Offset relative to owner card top-left so pinned panels follow their thread across drags & arrangements. */
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface CanvasQuotasTile {
  pinned: boolean;
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface CanvasPersistedState {
  mode: CanvasLayoutMode;
  arrangement: CanvasArrangement;
  sortOrder: CanvasSortOrder;
  scope: CanvasScope;
  /** Compact (tight overview) vs Islands (GTA-style spaced districts). */
  mapSpread: CanvasMapSpread;
  pinnedSpots: Record<CanvasLayoutMode, Record<string, PinnedSpot>>;
  /** Custom user-dragged district/frame positions per layout mode. */
  framePositions: Record<CanvasLayoutMode, Record<string, Point>>;
  /** Custom user-resized minimum district/frame sizes per layout mode. */
  frameSizes: Record<CanvasLayoutMode, Record<string, { w: number; h: number }>>;
  collapsedFrames: Record<string, boolean>;
  notes: CanvasStickyNote[];
  previews: CanvasWebPreview[];
  terminals: CanvasTerminalTile[];
  pinnedPanels: CanvasPinnedPanel[];
  quotasTile: CanvasQuotasTile;
  /** First-class Subscriptions island/district on Fleet Canvas (visible by default, toggleable in Usage). */
  showSubscriptionsIsland: boolean;
  shellTheme: "dark" | "light";
  /** Remembers the last preview URL entered per thread (t3-grid parity). */
  threadPreviewUrls: Record<string, string>;
  /** Custom resized card dimensions keyed by thread key. */
  cardSizes: Record<string, { w: number; h: number }>;
  /** Threads dragged off the bottom shelf onto the canvas so they stay visible even in Live mode. */
  pinnedShelfKeys: string[];
}

export const CANVAS_STORAGE_KEY = "t3code:custom-canvas:v1";

const VALID_MODES = new Set<CanvasLayoutMode>([
  "groups",
  "projects",
  "machines",
  "status",
  "labels",
  "flat",
]);
const VALID_ARRANGEMENTS = new Set<CanvasArrangement>([
  "auto",
  "columns",
  "grid",
  "radial",
  "timeline",
]);
const VALID_SORTS = new Set<CanvasSortOrder>(["recent", "status", "alpha"]);

export function loadCanvasState(): CanvasPersistedState {
  const emptyModeMap = <T,>(): Record<CanvasLayoutMode, Record<string, T>> => ({
    groups: {},
    projects: {},
    machines: {},
    status: {},
    labels: {},
    flat: {},
  });
  const defaultQuotasTile: CanvasQuotasTile = {
    pinned: false,
    x: 40,
    y: 40,
    w: 340,
    h: 360,
  };
  const fallback: CanvasPersistedState = {
    mode: "groups",
    arrangement: "auto",
    sortOrder: "recent",
    scope: "live",
    mapSpread: "compact",
    pinnedSpots: emptyModeMap<PinnedSpot>(),
    framePositions: emptyModeMap<Point>(),
    frameSizes: emptyModeMap<{ w: number; h: number }>(),
    collapsedFrames: {},
    notes: [],
    previews: [],
    terminals: [],
    pinnedPanels: [],
    quotasTile: defaultQuotasTile,
    showSubscriptionsIsland: true,
    shellTheme: "dark",
    threadPreviewUrls: {},
    cardSizes: {},
    pinnedShelfKeys: [],
  };
  try {
    const raw = window.localStorage.getItem(CANVAS_STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<CanvasPersistedState>;
    return {
      mode: parsed.mode && VALID_MODES.has(parsed.mode) ? parsed.mode : "groups",
      arrangement:
        parsed.arrangement && VALID_ARRANGEMENTS.has(parsed.arrangement)
          ? parsed.arrangement
          : "auto",
      sortOrder:
        parsed.sortOrder && VALID_SORTS.has(parsed.sortOrder) ? parsed.sortOrder : "recent",
      scope:
        parsed.scope === "live" ||
        parsed.scope === "24h" ||
        parsed.scope === "7d" ||
        parsed.scope === "all"
          ? parsed.scope
          : "live",
      mapSpread: parsed.mapSpread === "islands" ? "islands" : "compact",
      pinnedSpots: {
        groups: parsed.pinnedSpots?.groups ?? {},
        projects: parsed.pinnedSpots?.projects ?? {},
        machines: parsed.pinnedSpots?.machines ?? {},
        status: parsed.pinnedSpots?.status ?? {},
        labels: parsed.pinnedSpots?.labels ?? {},
        flat: parsed.pinnedSpots?.flat ?? {},
      },
      framePositions: {
        groups: parsed.framePositions?.groups ?? {},
        projects: parsed.framePositions?.projects ?? {},
        machines: parsed.framePositions?.machines ?? {},
        status: parsed.framePositions?.status ?? {},
        labels: parsed.framePositions?.labels ?? {},
        flat: parsed.framePositions?.flat ?? {},
      },
      frameSizes: {
        groups: parsed.frameSizes?.groups ?? {},
        projects: parsed.frameSizes?.projects ?? {},
        machines: parsed.frameSizes?.machines ?? {},
        status: parsed.frameSizes?.status ?? {},
        labels: parsed.frameSizes?.labels ?? {},
        flat: parsed.frameSizes?.flat ?? {},
      },
      collapsedFrames: parsed.collapsedFrames ?? {},
      notes: Array.isArray(parsed.notes) ? parsed.notes : [],
      previews: Array.isArray(parsed.previews) ? parsed.previews : [],
      terminals: Array.isArray(parsed.terminals) ? parsed.terminals : [],
      pinnedPanels: Array.isArray(parsed.pinnedPanels) ? parsed.pinnedPanels : [],
      quotasTile:
        parsed.quotasTile && typeof parsed.quotasTile === "object"
          ? {
              pinned: Boolean(parsed.quotasTile.pinned),
              x: Number.isFinite(parsed.quotasTile.x) ? parsed.quotasTile.x : defaultQuotasTile.x,
              y: Number.isFinite(parsed.quotasTile.y) ? parsed.quotasTile.y : defaultQuotasTile.y,
              w: Number.isFinite(parsed.quotasTile.w)
                ? Math.max(260, Math.min(560, parsed.quotasTile.w))
                : defaultQuotasTile.w,
              h: Number.isFinite(parsed.quotasTile.h)
                ? Math.max(200, Math.min(720, parsed.quotasTile.h))
                : defaultQuotasTile.h,
            }
          : defaultQuotasTile,
      showSubscriptionsIsland:
        typeof parsed.showSubscriptionsIsland === "boolean"
          ? parsed.showSubscriptionsIsland
          : true,
      shellTheme: parsed.shellTheme === "light" ? "light" : "dark",
      threadPreviewUrls:
        parsed.threadPreviewUrls && typeof parsed.threadPreviewUrls === "object"
          ? parsed.threadPreviewUrls
          : {},
      cardSizes:
        parsed.cardSizes && typeof parsed.cardSizes === "object" ? parsed.cardSizes : {},
      pinnedShelfKeys: Array.isArray(parsed.pinnedShelfKeys) ? parsed.pinnedShelfKeys : [],
    };
  } catch {
    return fallback;
  }
}

export function saveCanvasState(state: CanvasPersistedState): void {
  try {
    window.localStorage.setItem(CANVAS_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // ignore quota errors
  }
}

export type CanvasEdgeKind = "native" | "remote" | "branch" | "conceptual";

export interface CanvasEdge {
  id: string;
  fromKey: string;
  toKey: string;
  kind: CanvasEdgeKind;
  label?: string;
  removableLinkId?: string;
}

export interface CanvasFrame {
  id: string;
  title: string;
  subtitle?: string;
  color: string;
  icon?: string;
  kind: "group" | "project" | "machine" | "status" | "label" | "flat" | "subscriptions";
  groupId?: string | null;
  environmentId?: string;
  projectId?: string;
  labelId?: string | null;
  threadKeys: string[];
  rect: Rect;
  collapsed: boolean;
  /** True when the user dragged this district/island to a custom position on the map. */
  customPositioned?: boolean;
  /** Number of attached terminals / previews / panels / notes expanding this district. */
  attachedCount?: number;
  /** Total threads belonging to this district before any quiet-thread folding. */
  totalThreadCount?: number;
  /** Number of older idle/settled threads currently folded out of view in this district. */
  foldedQuietCount?: number;
  /** Number of quiet threads eligible to be folded (non-zero on large districts with >= 7 threads). */
  quietFoldableCount?: number;
}

export interface CanvasNodeLayout {
  thread: CustomThreadItem;
  rect: Rect;
  pinned: boolean;
  frameId: string;
}

export interface CanvasLayoutResult {
  frames: CanvasFrame[];
  nodes: CanvasNodeLayout[];
  nodeByKey: Map<string, CanvasNodeLayout>;
  edges: CanvasEdge[];
  bounds: Rect;
}

export function computeCanvasEdges(
  visibleThreads: readonly CustomThreadItem[],
  parentByThreadKey: Record<string, string>,
  threadLinks: readonly CustomThreadLink[],
): CanvasEdge[] {
  const byKey = new Map(visibleThreads.map((t) => [t.key, t]));
  const edges: CanvasEdge[] = [];
  const seen = new Set<string>();

  const pushEdge = (edge: CanvasEdge) => {
    if (edge.fromKey === edge.toKey) return;
    if (!byKey.has(edge.fromKey) || !byKey.has(edge.toKey)) return;
    const sig =
      edge.kind === "conceptual"
        ? [edge.fromKey, edge.toKey].sort().join("<->") + ":conceptual"
        : `${edge.fromKey}->${edge.toKey}:${edge.kind}`;
    if (seen.has(sig)) return;
    seen.add(sig);
    edges.push(edge);
  };

  // 1. Native delegation / subagent / fork edges
  for (const t of visibleThreads) {
    if (t.nativeParentKey && byKey.has(t.nativeParentKey)) {
      const parent = byKey.get(t.nativeParentKey)!;
      const crossMachine = parent.environmentId !== t.environmentId;
      pushEdge({
        id: `native:${parent.key}->${t.key}`,
        fromKey: parent.key,
        toKey: t.key,
        kind: crossMachine ? "remote" : "native",
        ...(crossMachine ? { label: "cross-machine" } : {}),
      });
    }
  }

  // 2. Manual parent overrides from sidebar nesting (when distinct from native)
  for (const t of visibleThreads) {
    const manualParent = parentByThreadKey[t.key];
    if (manualParent && manualParent !== t.nativeParentKey && byKey.has(manualParent)) {
      pushEdge({
        id: `parent:${manualParent}->${t.key}`,
        fromKey: manualParent,
        toKey: t.key,
        kind: "conceptual",
        label: "nested",
      });
    }
  }

  // 3. Explicit canvas links (+ branch & conceptual links)
  for (const link of threadLinks) {
    if (!byKey.has(link.fromKey) || !byKey.has(link.toKey)) continue;
    pushEdge({
      id: `link:${link.id}`,
      fromKey: link.fromKey,
      toKey: link.toKey,
      kind: link.kind === "branch" ? "branch" : "conceptual",
      ...(link.label ? { label: link.label } : {}),
      removableLinkId: link.id,
    });
  }

  return edges;
}

const FRAME_PALETTE = [
  "#0284c7",
  "#7c3aed",
  "#059669",
  "#d97706",
  "#e11d48",
  "#0d9488",
  "#4f46e5",
];

function hashColor(seed: string): string {
  let h = 0;
  for (let i = 0; i < seed.length; i++) {
    h = (h * 31 + seed.charCodeAt(i)) | 0;
  }
  return FRAME_PALETTE[Math.abs(h) % FRAME_PALETTE.length] ?? "#0284c7";
}

interface BucketSpec {
  id: string;
  title: string;
  subtitle?: string;
  color: string;
  icon?: string;
  kind: "group" | "project" | "machine" | "status" | "label" | "flat" | "subscriptions";
  groupId?: string | null;
  environmentId?: string;
  projectId?: string;
  labelId?: string | null;
  threads: CustomThreadItem[];
}

function statusPriority(t: CustomThreadItem): number {
  if (t.hasPendingApproval) return 0;
  if (t.status === "working") return 1;
  if (t.status === "idle") return 2;
  if (t.status === "settled") return 3;
  return 4;
}

function sortBucketThreads(
  threads: readonly CustomThreadItem[],
  sortOrder: CanvasSortOrder,
): CustomThreadItem[] {
  const copy = [...threads];
  if (sortOrder === "alpha") {
    copy.sort((a, b) => a.title.localeCompare(b.title));
  } else if (sortOrder === "status") {
    copy.sort(
      (a, b) => statusPriority(a) - statusPriority(b) || b.updatedAtMs - a.updatedAtMs,
    );
  } else {
    copy.sort((a, b) => b.updatedAtMs - a.updatedAtMs);
  }
  return copy;
}

/**
 * Splits a district's threads into high-signal "active" threads (approvals, working, pinned,
 * plus most recent up to `minActive`) and older idle/settled "quiet" threads that can be folded.
 */
export function partitionActiveAndQuietThreads(
  threads: readonly CustomThreadItem[],
  minActive = 4,
): { active: CustomThreadItem[]; quiet: CustomThreadItem[] } {
  const byRecency = [...threads].sort((a, b) => b.updatedAtMs - a.updatedAtMs);
  const activeSet = new Set<string>();
  for (const t of byRecency) {
    if (t.hasPendingApproval || t.status === "working" || t.pinned) {
      activeSet.add(t.key);
    }
  }
  for (const t of byRecency) {
    if (activeSet.size >= minActive) break;
    activeSet.add(t.key);
  }
  const active: CustomThreadItem[] = [];
  const quiet: CustomThreadItem[] = [];
  for (const t of threads) {
    if (activeSet.has(t.key)) active.push(t);
    else quiet.push(t);
  }
  return { active, quiet };
}

/**
 * Lay out threads inside a bucket according to the selected dynamic arrangement.
 */
function layoutBucketThreads(
  rawThreads: readonly CustomThreadItem[],
  edges: readonly CanvasEdge[],
  arrangement: CanvasArrangement,
  sortOrder: CanvasSortOrder,
  mobileCompact = false,
): Map<string, Point> {
  const threads = sortBucketThreads(rawThreads, sortOrder);
  const positions = new Map<string, Point>();
  if (threads.length === 0) return positions;

  // 1. Kanban Columns: crisp single-column vertical stack inside each swimlane frame
  if (arrangement === "columns") {
    threads.forEach((t, i) => {
      positions.set(t.key, { x: 0, y: i * (CARD_H + CARD_GAP_Y) });
    });
    return positions;
  }

  // 1b. Mobile adaptive balanced island grid:
  // 1-4 threads -> 1 col (~300px wide, 100% zoom), 5-10 -> 2 cols, 11+ -> 3 cols (~1:1 aspect ratio)
  if (mobileCompact && (arrangement === "auto" || arrangement === "grid")) {
    const cols = threads.length >= 11 ? 3 : threads.length >= 5 ? 2 : 1;
    threads.forEach((t, i) => {
      const col = i % cols;
      const row = Math.floor(i / cols);
      positions.set(t.key, {
        x: col * (CARD_W + CARD_GRID_GAP_X),
        y: row * (CARD_H + CARD_GAP_Y),
      });
    });
    return positions;
  }

  // 2. Compact Grid: uniform balanced multi-column grid
  if (arrangement === "grid") {
    const cols =
      threads.length >= 10 ? 4 : threads.length >= 5 ? 3 : threads.length >= 2 ? 2 : 1;
    threads.forEach((t, i) => {
      const col = i % cols;
      const row = Math.floor(i / cols);
      positions.set(t.key, {
        x: col * (CARD_W + CARD_GRID_GAP_X),
        y: row * (CARD_H + CARD_GAP_Y),
      });
    });
    return positions;
  }

  // 3. Timeline (Horizontal): chronological left-to-right flow (newest left, wrapping gently every 5)
  if (arrangement === "timeline") {
    const chrono = [...rawThreads].sort((a, b) => b.updatedAtMs - a.updatedAtMs);
    const perRow = Math.max(2, Math.min(5, chrono.length));
    chrono.forEach((t, i) => {
      const col = i % perRow;
      const row = Math.floor(i / perRow);
      positions.set(t.key, {
        x: col * (CARD_W + 32),
        y: row * (CARD_H + 30),
      });
    });
    return positions;
  }

  // 4. Hub & Spoke (Radial): place linked hubs at cluster centers with spokes fanned radially
  if (arrangement === "radial") {
    const localKeys = new Set(threads.map((t) => t.key));
    const adj = new Map<string, string[]>();
    for (const t of threads) adj.set(t.key, []);
    for (const e of edges) {
      if (localKeys.has(e.fromKey) && localKeys.has(e.toKey)) {
        adj.get(e.fromKey)!.push(e.toKey);
        adj.get(e.toKey)!.push(e.fromKey);
      }
    }
    // Order hubs by highest degree first
    const byDegree = [...threads].sort(
      (a, b) => (adj.get(b.key)?.length ?? 0) - (adj.get(a.key)?.length ?? 0),
    );
    const placed = new Set<string>();
    const placedRects: Rect[] = [];
    let clusterTop = 0;

    for (const hub of byDegree) {
      if (placed.has(hub.key)) continue;
      const spokes = (adj.get(hub.key) ?? []).filter((k) => !placed.has(k));
      if (spokes.length === 0) continue;

      placed.add(hub.key);
      const radiusX = CARD_W + 62;
      const radiusY = CARD_H + 46;
      const cx = radiusX;
      const cy = clusterTop + radiusY;

      const hubPt = resolveNonOverlappingRelPosition({ x: cx, y: cy }, placedRects);
      positions.set(hub.key, hubPt);
      placedRects.push({ x: hubPt.x, y: hubPt.y, w: CARD_W, h: CARD_H });

      spokes.forEach((sk, idx) => {
        placed.add(sk);
        const angle = (idx / spokes.length) * Math.PI * 2 - Math.PI / 6;
        const desired = {
          x: Math.max(0, Math.round(cx + Math.cos(angle) * radiusX)),
          y: Math.max(0, Math.round(cy + Math.sin(angle) * radiusY)),
        };
        const clean = resolveNonOverlappingRelPosition(desired, placedRects);
        positions.set(sk, clean);
        placedRects.push({ x: clean.x, y: clean.y, w: CARD_W, h: CARD_H });
      });

      const bottom = placedRects.reduce((m, r) => Math.max(m, r.y + r.h), clusterTop);
      clusterTop = bottom + CARD_GAP_Y * 2;
    }

    // Place remaining unlinked cards cleanly in a grid below radial hubs
    const leftovers = threads.filter((t) => !placed.has(t.key));
    const cols = leftovers.length >= 6 ? 3 : 2;
    leftovers.forEach((t, i) => {
      const desired = {
        x: (i % cols) * (CARD_W + CARD_GRID_GAP_X),
        y: clusterTop + Math.floor(i / cols) * (CARD_H + CARD_GAP_Y),
      };
      const clean = resolveNonOverlappingRelPosition(desired, placedRects);
      positions.set(t.key, clean);
      placedRects.push({ x: clean.x, y: clean.y, w: CARD_W, h: CARD_H });
    });
    return positions;
  }

  // 5. Auto (Tree + Grid): hub-and-spoke tree when linked, balanced grid when flat
  const localKeys = new Set(threads.map((t) => t.key));
  const childrenMap = new Map<string, string[]>();
  const hasLocalParent = new Set<string>();

  const directed = edges.filter(
    (e) =>
      localKeys.has(e.fromKey) &&
      localKeys.has(e.toKey) &&
      (e.kind === "native" || e.kind === "remote" || e.kind === "branch"),
  );
  for (const e of directed) {
    if (hasLocalParent.has(e.toKey)) continue;
    const arr = childrenMap.get(e.fromKey) ?? [];
    arr.push(e.toKey);
    childrenMap.set(e.fromKey, arr);
    hasLocalParent.add(e.toKey);
  }

  const conceptual = edges.filter(
    (e) => localKeys.has(e.fromKey) && localKeys.has(e.toKey) && e.kind === "conceptual",
  );
  const isDescendant = (ancestor: string, candidate: string): boolean => {
    const stack = [ancestor];
    const visited = new Set<string>();
    while (stack.length > 0) {
      const cur = stack.pop()!;
      if (cur === candidate) return true;
      if (visited.has(cur)) continue;
      visited.add(cur);
      for (const ch of childrenMap.get(cur) ?? []) stack.push(ch);
    }
    return false;
  };
  for (const e of conceptual) {
    if (!hasLocalParent.has(e.toKey) && !isDescendant(e.toKey, e.fromKey)) {
      const arr = childrenMap.get(e.fromKey) ?? [];
      arr.push(e.toKey);
      childrenMap.set(e.fromKey, arr);
      hasLocalParent.add(e.toKey);
    }
  }

  const roots = threads.filter((t) => !hasLocalParent.has(t.key));
  if (roots.length === 0 && threads.length > 0) {
    roots.push(threads[0]!);
  }

  const placed = new Set<string>();
  let cursorRow = 0;

  const placeSubtree = (key: string, depth: number): { topRow: number; bottomRow: number } => {
    placed.add(key);
    const kids = (childrenMap.get(key) ?? []).filter((k) => !placed.has(k));
    if (kids.length === 0) {
      const row = cursorRow;
      cursorRow += 1;
      positions.set(key, {
        x: depth * (CARD_W + CARD_GAP_X),
        y: row * (CARD_H + CARD_GAP_Y),
      });
      return { topRow: row, bottomRow: row };
    }
    const firstStart = cursorRow;
    let lastEnd = firstStart;
    for (const kid of kids) {
      const span = placeSubtree(kid, depth + 1);
      lastEnd = span.bottomRow;
    }
    const midRow = (firstStart + lastEnd) / 2;
    positions.set(key, {
      x: depth * (CARD_W + CARD_GAP_X),
      y: midRow * (CARD_H + CARD_GAP_Y),
    });
    return { topRow: firstStart, bottomRow: lastEnd };
  };

  for (const root of roots) {
    if (!placed.has(root.key)) {
      placeSubtree(root.key, 0);
    }
  }
  for (const t of threads) {
    if (!placed.has(t.key)) {
      placeSubtree(t.key, 0);
    }
  }

  const maxDepth = Math.max(
    0,
    ...[...positions.values()].map((p) => Math.round(p.x / (CARD_W + CARD_GAP_X))),
  );
  if (maxDepth === 0 && threads.length >= 4) {
    const cols = threads.length >= 9 ? 3 : 2;
    threads.forEach((t, i) => {
      const col = i % cols;
      const row = Math.floor(i / cols);
      positions.set(t.key, {
        x: col * (CARD_W + CARD_GRID_GAP_X),
        y: row * (CARD_H + CARD_GAP_Y),
      });
    });
  }

  return positions;
}

/**
 * Resolves axis-aligned overlaps between district/island frames so dynamically growing
 * or dragged districts smoothly push neighboring islands apart without collisions.
 */
export function resolveFrameCollisions(
  rects: readonly Rect[],
  pinnedIndices: ReadonlySet<number>,
  gapX: number,
  gapY: number,
  maxIterations = 24,
): Rect[] {
  const out = rects.map((r) => ({ ...r }));
  for (let iter = 0; iter < maxIterations; iter++) {
    let moved = false;
    for (let i = 0; i < out.length; i++) {
      for (let j = i + 1; j < out.length; j++) {
        const a = out[i]!;
        const b = out[j]!;
        const overlapX = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) + gapX;
        const overlapY = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y) + gapY;
        if (overlapX <= 0 || overlapY <= 0) continue;

        moved = true;
        const aPinned = pinnedIndices.has(i);
        const bPinned = pinnedIndices.has(j);

        const pushHorizontal = overlapX <= overlapY;
        if (pushHorizontal) {
          const aCenter = a.x + a.w / 2;
          const bCenter = b.x + b.w / 2;
          const dir = bCenter >= aCenter ? 1 : -1;
          if (aPinned && !bPinned) {
            b.x += dir * overlapX;
          } else if (bPinned && !aPinned) {
            a.x -= dir * overlapX;
          } else {
            const half = Math.ceil(overlapX / 2);
            a.x -= dir * half;
            b.x += dir * (overlapX - half);
          }
        } else {
          const aCenter = a.y + a.h / 2;
          const bCenter = b.y + b.h / 2;
          const dir = bCenter >= aCenter ? 1 : -1;
          if (aPinned && !bPinned) {
            b.y += dir * overlapY;
          } else if (bPinned && !aPinned) {
            a.y -= dir * overlapY;
          } else {
            const half = Math.ceil(overlapY / 2);
            a.y -= dir * half;
            b.y += dir * (overlapY - half);
          }
        }
      }
    }
    if (!moved) break;
  }
  return out;
}

export function computeCanvasLayout(params: {
  mode: CanvasLayoutMode;
  arrangement?: CanvasArrangement;
  sortOrder?: CanvasSortOrder;
  mapSpread?: CanvasMapSpread;
  visibleThreads: readonly CustomThreadItem[];
  groups: readonly CustomGroup[];
  labels?: readonly CustomLabel[];
  effectiveLabelsOfThread?: Map<string, string[]>;
  environments: readonly CustomEnvironmentItem[];
  groupOfThread: Map<string, string>;
  parentByThreadKey: Record<string, string>;
  threadLinks: readonly CustomThreadLink[];
  pinnedSpots: Record<string, PinnedSpot>;
  framePositions?: Record<string, Point>;
  frameSizes?: Record<string, { w: number; h: number }>;
  collapsedFrames: Record<string, boolean>;
  cardSizes?: Record<string, { w: number; h: number }>;
  includeEmptyGroupIds?: ReadonlySet<string>;
  /** Attached item footprints (offsets relative to owner card top-left) per thread key. */
  attachedFootprints?: ReadonlyMap<string, ReadonlyArray<Rect>>;
  /** Mobile narrow-viewport mode: adaptive balanced 1/2/3-column islands for readable clustering. */
  mobileCompact?: boolean;
  /** District frame IDs where older idle/settled "quiet" threads are folded away. */
  foldedQuietFrames?: ReadonlySet<string>;
  /** Include the first-class Subscriptions Quotas district/island on the canvas. */
  includeSubscriptionsIsland?: boolean;
  /** Compact subtitle badge for the Subscriptions island (e.g. "42% left"). */
  subscriptionsSubtitle?: string;
  /** Severity-aware accent color for the Subscriptions island. */
  subscriptionsColor?: string;
}): CanvasLayoutResult {
  const {
    mode,
    arrangement = "auto",
    sortOrder = "recent",
    mapSpread = "compact",
    visibleThreads,
    groups,
    labels = [],
    effectiveLabelsOfThread,
    environments,
    groupOfThread,
    parentByThreadKey,
    threadLinks,
    pinnedSpots,
    framePositions = {},
    frameSizes = {},
    collapsedFrames,
    cardSizes = {},
    includeEmptyGroupIds,
    attachedFootprints,
    mobileCompact = false,
    foldedQuietFrames,
    includeSubscriptionsIsland = false,
    subscriptionsSubtitle,
    subscriptionsColor = "#8b5cf6",
  } = params;
  const sizeOf = (key: string) => {
    const custom = cardSizes[key];
    return {
      w: custom && Number.isFinite(custom.w) ? Math.max(220, Math.min(540, custom.w)) : CARD_W,
      h: custom && Number.isFinite(custom.h) ? Math.max(92, Math.min(340, custom.h)) : CARD_H,
    };
  };

  const edges = computeCanvasEdges(visibleThreads, parentByThreadKey, threadLinks);
  const buckets: BucketSpec[] = [];

  if (mode === "groups") {
    const byGroup = new Map<string, CustomThreadItem[]>();
    const ungrouped: CustomThreadItem[] = [];
    for (const t of visibleThreads) {
      const gid = groupOfThread.get(t.key);
      if (gid) {
        const list = byGroup.get(gid) ?? [];
        list.push(t);
        byGroup.set(gid, list);
      } else {
        ungrouped.push(t);
      }
    }
    for (const g of groups) {
      const list = byGroup.get(g.id) ?? [];
      if (list.length === 0 && !includeEmptyGroupIds?.has(g.id)) continue;
      buckets.push({
        id: `grp:${g.id}`,
        title: g.name,
        subtitle:
          list.length === 0
            ? "empty group"
            : `${list.length} ${list.length === 1 ? "thread" : "threads"}`,
        color: g.color,
        ...(g.icon ? { icon: g.icon } : {}),
        kind: "group",
        groupId: g.id,
        threads: list,
      });
    }
    if (ungrouped.length > 0) {
      buckets.push({
        id: "grp:ungrouped",
        title: "Ungrouped",
        subtitle: `${ungrouped.length} ${ungrouped.length === 1 ? "thread" : "threads"}`,
        color: "#64748b",
        kind: "group",
        groupId: null,
        threads: ungrouped,
      });
    }
  } else if (mode === "projects") {
    const byProj = new Map<string, CustomThreadItem[]>();
    for (const t of visibleThreads) {
      const pid = `${t.environmentId}:${t.projectId}`;
      const list = byProj.get(pid) ?? [];
      list.push(t);
      byProj.set(pid, list);
    }
    for (const [pid, list] of byProj) {
      const first = list[0]!;
      buckets.push({
        id: `proj:${pid}`,
        title: first.projectName,
        subtitle: `${first.environmentLabel} · ${list.length}`,
        color: hashColor(pid),
        kind: "project",
        environmentId: first.environmentId,
        projectId: first.projectId,
        threads: list,
      });
    }
  } else if (mode === "status") {
    const lanes: Array<{
      id: string;
      title: string;
      color: string;
      threads: CustomThreadItem[];
    }> = [
      { id: "status:needs-input", title: "Needs Input", color: "#d97706", threads: [] },
      { id: "status:working", title: "Working", color: "#059669", threads: [] },
      { id: "status:idle", title: "Idle / Review", color: "#0284c7", threads: [] },
      { id: "status:settled", title: "Settled", color: "#64748b", threads: [] },
      { id: "status:archived", title: "Archived", color: "#475569", threads: [] },
    ];
    for (const t of visibleThreads) {
      if (t.hasPendingApproval) lanes[0]!.threads.push(t);
      else if (t.status === "working") lanes[1]!.threads.push(t);
      else if (t.status === "idle") lanes[2]!.threads.push(t);
      else if (t.status === "settled") lanes[3]!.threads.push(t);
      else lanes[4]!.threads.push(t);
    }
    for (const lane of lanes) {
      if (lane.threads.length === 0) continue;
      buckets.push({
        id: lane.id,
        title: lane.title,
        subtitle: `${lane.threads.length} ${lane.threads.length === 1 ? "thread" : "threads"}`,
        color: lane.color,
        kind: "status",
        threads: lane.threads,
      });
    }
  } else if (mode === "labels") {
    const byLabel = new Map<string, CustomThreadItem[]>();
    const unlabeled: CustomThreadItem[] = [];
    for (const t of visibleThreads) {
      const lids = effectiveLabelsOfThread?.get(t.key) ?? [];
      const firstLabel = lids[0];
      if (firstLabel) {
        const list = byLabel.get(firstLabel) ?? [];
        list.push(t);
        byLabel.set(firstLabel, list);
      } else {
        unlabeled.push(t);
      }
    }
    for (const lbl of labels) {
      const list = byLabel.get(lbl.id);
      if (!list || list.length === 0) continue;
      buckets.push({
        id: `lbl:${lbl.id}`,
        title: lbl.name,
        subtitle: `${list.length} ${list.length === 1 ? "thread" : "threads"}`,
        color: lbl.color,
        kind: "label",
        labelId: lbl.id,
        threads: list,
      });
    }
    if (unlabeled.length > 0) {
      buckets.push({
        id: "lbl:unlabeled",
        title: "Unlabeled",
        subtitle: `${unlabeled.length} ${unlabeled.length === 1 ? "thread" : "threads"}`,
        color: "#64748b",
        kind: "label",
        labelId: null,
        threads: unlabeled,
      });
    }
  } else if (mode === "flat") {
    if (visibleThreads.length > 0) {
      buckets.push({
        id: "flat:all",
        title: "All Threads",
        subtitle: `${visibleThreads.length} ${visibleThreads.length === 1 ? "thread" : "threads"}`,
        color: "#0284c7",
        kind: "flat",
        threads: [...visibleThreads],
      });
    }
  } else {
    const envById = new Map(environments.map((e) => [e.id, e]));
    const byEnv = new Map<string, CustomThreadItem[]>();
    for (const t of visibleThreads) {
      const list = byEnv.get(t.environmentId) ?? [];
      list.push(t);
      byEnv.set(t.environmentId, list);
    }
    for (const env of environments) {
      const list = byEnv.get(env.id);
      if (!list || list.length === 0) continue;
      buckets.push({
        id: `env:${env.id}`,
        title: env.label,
        subtitle: env.connected ? `online · ${list.length}` : `offline · ${list.length}`,
        color: env.isPrimary ? "#0284c7" : hashColor(env.id),
        kind: "machine",
        environmentId: env.id,
        threads: list,
      });
    }
    for (const [envId, list] of byEnv) {
      if (envById.has(envId)) continue;
      buckets.push({
        id: `env:${envId}`,
        title: list[0]?.environmentLabel ?? envId,
        subtitle: `${list.length} threads`,
        color: hashColor(envId),
        kind: "machine",
        environmentId: envId,
        threads: list,
      });
    }
  }

  if (includeSubscriptionsIsland) {
    buckets.push({
      id: SUBSCRIPTIONS_FRAME_ID,
      title: "Subscriptions",
      subtitle: subscriptionsSubtitle ?? "Quotas",
      color: subscriptionsColor,
      kind: "subscriptions",
      threads: [],
    });
  }

  const frames: CanvasFrame[] = [];
  const nodes: CanvasNodeLayout[] = [];
  const nodeByKey = new Map<string, CanvasNodeLayout>();

  const isIslands = mapSpread === "islands";
  const gapX = isIslands ? ISLAND_GAP_X : FRAME_GAP_X;
  const gapY = isIslands ? ISLAND_GAP_Y : FRAME_GAP_Y;
  const islandBreathPad = isIslands ? 28 : 0;

  // Kanban Columns (and mobile Islands) arranges frames side-by-side horizontally for smooth left/right hopping;
  // other modes use balanced 2-column masonry.
  const colCount =
    arrangement === "columns" || (mobileCompact && isIslands)
      ? Math.max(1, buckets.length)
      : buckets.length >= 2
        ? 2
        : 1;
  const colY = Array.from({ length: colCount }, () => 40);
  const colWidths = Array.from({ length: colCount }, () => 0);

  // Precompute internal layouts (including valid frame-relative pinned spots AND attached
  // terminals/previews/notes/panels) so every district grows dynamically in any direction!
  const precomputed = buckets.map((bucket) => {
    const collapsed = Boolean(collapsedFrames[bucket.id]);
    const totalThreadCount = bucket.threads.length;
    const { active: activeThreads, quiet: quietThreads } =
      totalThreadCount >= 7
        ? partitionActiveAndQuietThreads(bucket.threads, 4)
        : { active: bucket.threads, quiet: [] as CustomThreadItem[] };
    const quietFoldableCount = quietThreads.length >= 2 ? quietThreads.length : 0;
    const isFoldedQuiet = quietFoldableCount >= 2 && Boolean(foldedQuietFrames?.has(bucket.id));
    const displayThreads = isFoldedQuiet ? activeThreads : bucket.threads;
    const foldedQuietCount = isFoldedQuiet ? quietThreads.length : 0;

    const relPositions = collapsed
      ? new Map<string, Point>()
      : layoutBucketThreads(displayThreads, edges, arrangement, sortOrder, mobileCompact);
    const pinnedInFrame = new Set<string>();

    if (!collapsed) {
      // Apply frame-anchored pinned spots first (skipped on mobileCompact so desktop wide pins don't blow out narrow mobile islands)
      const placedRects: Rect[] = [];
      for (const thread of displayThreads) {
        const pin = mobileCompact ? undefined : pinnedSpots[thread.key];
        if (
          pin &&
          pin.frameId === bucket.id &&
          typeof pin.relX === "number" &&
          typeof pin.relY === "number" &&
          Number.isFinite(pin.relX) &&
          Number.isFinite(pin.relY)
        ) {
          const sz = sizeOf(thread.key);
          const clean = resolveNonOverlappingRelPosition(
            { x: Math.max(0, pin.relX), y: Math.max(0, pin.relY) },
            placedRects,
            sz.w,
            sz.h,
          );
          relPositions.set(thread.key, clean);
          pinnedInFrame.add(thread.key);
          placedRects.push({ x: clean.x, y: clean.y, w: sz.w, h: sz.h });
        }
      }
      // Ensure auto-laid-out sibling cards also never overlap any frame-pinned cards
      for (const thread of displayThreads) {
        if (pinnedInFrame.has(thread.key)) continue;
        const sz = sizeOf(thread.key);
        const base = relPositions.get(thread.key) ?? { x: 0, y: 0 };
        const clean = resolveNonOverlappingRelPosition(base, placedRects, sz.w, sz.h);
        relPositions.set(thread.key, clean);
        placedRects.push({ x: clean.x, y: clean.y, w: sz.w, h: sz.h });
      }
    }

    let minX = 0;
    let minY = 0;
    let maxX = CARD_W;
    let maxY = CARD_H;
    let attachedCount = 0;

    if (!collapsed) {
      for (const [k, p] of relPositions.entries()) {
        const sz = sizeOf(k);
        minX = Math.min(minX, p.x);
        minY = Math.min(minY, p.y);
        maxX = Math.max(maxX, p.x + sz.w);
        maxY = Math.max(maxY, p.y + sz.h);

        const attachments = attachedFootprints?.get(k);
        if (attachments && attachments.length > 0) {
          attachedCount += attachments.length;
          for (const att of attachments) {
            const ax = p.x + att.x;
            const ay = p.y + att.y;
            minX = Math.min(minX, ax);
            minY = Math.min(minY, ay);
            maxX = Math.max(maxX, ax + att.w);
            maxY = Math.max(maxY, ay + att.h);
          }
        }
      }
      // If any attached panel/terminal expanded left or upward, shift interior coordinates cleanly
      if (minX < 0 || minY < 0) {
        const shiftX = minX < 0 ? -minX : 0;
        const shiftY = minY < 0 ? -minY : 0;
        for (const [k, p] of relPositions.entries()) {
          relPositions.set(k, { x: p.x + shiftX, y: p.y + shiftY });
        }
        maxX += shiftX;
        maxY += shiftY;
      }
    } else {
      for (const thread of bucket.threads) {
        attachedCount += attachedFootprints?.get(thread.key)?.length ?? 0;
      }
    }

    // Compact mode always packs tightly around content; custom resized workspaces belong to Islands.
    const customSize = isIslands ? frameSizes[bucket.id] : undefined;
    const isSubscriptions = bucket.kind === "subscriptions";
    const autoW = isSubscriptions
      ? mobileCompact
        ? 312
        : 368
      : maxX + FRAME_PAD_X * 2 + islandBreathPad;
    const autoH = isSubscriptions
      ? mobileCompact
        ? 360
        : 330
      : maxY + FRAME_PAD_TOP + FRAME_PAD_BOTTOM + islandBreathPad;
    const w = collapsed
      ? 280
      : Math.max(
          autoW,
          customSize && Number.isFinite(customSize.w) ? customSize.w : 0,
        );
    const h = collapsed
      ? 46
      : Math.max(
          autoH,
          customSize && Number.isFinite(customSize.h) ? customSize.h : 0,
        );
    return {
      bucket,
      displayThreads,
      totalThreadCount,
      foldedQuietCount,
      quietFoldableCount,
      collapsed,
      relPositions,
      pinnedInFrame,
      w,
      h,
      attachedCount,
    };
  });

  // First pass: assign auto-placed districts greedily to the shortest column
  const colAssignments: number[] = [];
  for (const item of precomputed) {
    let bestCol = 0;
    for (let c = 1; c < colCount; c++) {
      if (colY[c]! < colY[bestCol]!) bestCol = c;
    }
    colAssignments.push(bestCol);
    colWidths[bestCol] = Math.max(colWidths[bestCol]!, item.w);
    colY[bestCol] = colY[bestCol]! + item.h + gapY;
  }

  // Second pass: compute initial x, y coordinates (honoring user-dragged framePositions)
  const colX: number[] = [40];
  for (let c = 1; c < colCount; c++) {
    colX.push(colX[c - 1]! + colWidths[c - 1]! + gapX);
  }
  const curY = Array.from({ length: colCount }, () => 40);

  const initialFrameRects: Rect[] = [];
  const pinnedFrameIndices = new Set<number>();

  precomputed.forEach((item, idx) => {
    const col = colAssignments[idx]!;
    const autoX = colX[col]!;
    const autoY = curY[col]!;
    curY[col] = autoY + item.h + gapY;

    // Compact mode snaps every frame tightly into the overview grid; Islands preserves custom placement.
    const customPos = isIslands ? framePositions[item.bucket.id] : undefined;
    if (
      customPos &&
      typeof customPos.x === "number" &&
      typeof customPos.y === "number" &&
      Number.isFinite(customPos.x) &&
      Number.isFinite(customPos.y)
    ) {
      pinnedFrameIndices.add(idx);
      initialFrameRects.push({ x: customPos.x, y: customPos.y, w: item.w, h: item.h });
    } else {
      initialFrameRects.push({ x: autoX, y: autoY, w: item.w, h: item.h });
    }
  });

  // Third pass: collision-free district repulsion so growing/dragged islands push neighbors apart
  const resolvedFrameRects = resolveFrameCollisions(
    initialFrameRects,
    pinnedFrameIndices,
    gapX,
    gapY,
  );

  precomputed.forEach((item, idx) => {
    const frameRect = resolvedFrameRects[idx]!;
    const fx = frameRect.x;
    const fy = frameRect.y;

    if (!item.collapsed) {
      for (const thread of item.displayThreads) {
        const rel = item.relPositions.get(thread.key) ?? { x: 0, y: 0 };
        const nx = fx + FRAME_PAD_X + rel.x;
        const ny = fy + FRAME_PAD_TOP + rel.y;
        const sz = sizeOf(thread.key);
        const rect: Rect = { x: nx, y: ny, w: sz.w, h: sz.h };
        const layoutNode: CanvasNodeLayout = {
          thread,
          rect,
          pinned: item.pinnedInFrame.has(thread.key),
          frameId: item.bucket.id,
        };
        nodes.push(layoutNode);
        nodeByKey.set(thread.key, layoutNode);
      }
    }

    frames.push({
      id: item.bucket.id,
      title: item.bucket.title,
      ...(item.bucket.subtitle ? { subtitle: item.bucket.subtitle } : {}),
      color: item.bucket.color,
      ...(item.bucket.icon ? { icon: item.bucket.icon } : {}),
      kind: item.bucket.kind,
      ...(item.bucket.groupId !== undefined ? { groupId: item.bucket.groupId } : {}),
      ...(item.bucket.environmentId ? { environmentId: item.bucket.environmentId } : {}),
      ...(item.bucket.projectId ? { projectId: item.bucket.projectId } : {}),
      threadKeys: item.displayThreads.map((t) => t.key),
      rect: frameRect,
      collapsed: item.collapsed,
      customPositioned: pinnedFrameIndices.has(idx),
      attachedCount: item.attachedCount,
      totalThreadCount: item.totalThreadCount,
      foldedQuietCount: item.foldedQuietCount,
      quietFoldableCount: item.quietFoldableCount,
    });
  });

  // Compute bounding box
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const f of frames) {
    minX = Math.min(minX, f.rect.x);
    minY = Math.min(minY, f.rect.y);
    maxX = Math.max(maxX, f.rect.x + f.rect.w);
    maxY = Math.max(maxY, f.rect.y + f.rect.h);
  }
  for (const n of nodes) {
    minX = Math.min(minX, n.rect.x);
    minY = Math.min(minY, n.rect.y);
    maxX = Math.max(maxX, n.rect.x + n.rect.w);
    maxY = Math.max(maxY, n.rect.y + n.rect.h);
  }
  const bounds: Rect =
    Number.isFinite(minX) && Number.isFinite(maxX)
      ? { x: minX, y: minY, w: Math.max(320, maxX - minX), h: Math.max(240, maxY - minY) }
      : { x: 0, y: 0, w: 800, h: 500 };

  return { frames, nodes, nodeByKey, edges, bounds };
}

export function computeEdgePath(from: Rect, to: Rect): { path: string; midX: number; midY: number } {
  const fx = from.x + from.w / 2;
  const fy = from.y + from.h / 2;
  const tx = to.x + to.w / 2;
  const ty = to.y + to.h / 2;
  const dx = tx - fx;
  const dy = ty - fy;

  if (Math.abs(dx) >= Math.abs(dy) * 0.75) {
    const startX = dx >= 0 ? from.x + from.w : from.x;
    const startY = fy;
    const endX = dx >= 0 ? to.x : to.x + to.w;
    const endY = ty;
    const bend = Math.max(44, Math.min(180, Math.abs(endX - startX) * 0.48));
    const c1x = dx >= 0 ? startX + bend : startX - bend;
    const c2x = dx >= 0 ? endX - bend : endX + bend;
    return {
      path: `M ${startX} ${startY} C ${c1x} ${startY}, ${c2x} ${endY}, ${endX} ${endY}`,
      midX: (startX + endX) / 2,
      midY: (startY + endY) / 2,
    };
  }

  const startX = fx;
  const startY = dy >= 0 ? from.y + from.h : from.y;
  const endX = tx;
  const endY = dy >= 0 ? to.y : to.y + to.h;
  const bend = Math.max(36, Math.min(140, Math.abs(endY - startY) * 0.45));
  const c1y = dy >= 0 ? startY + bend : startY - bend;
  const c2y = dy >= 0 ? endY - bend : endY + bend;
  return {
    path: `M ${startX} ${startY} C ${startX} ${c1y}, ${endX} ${c2y}, ${endX} ${endY}`,
    midX: (startX + endX) / 2,
    midY: (startY + endY) / 2,
  };
}

export type SpatialDirection = "left" | "right" | "up" | "down";

export function findSpatialNeighbor(
  currentKey: string,
  direction: SpatialDirection,
  nodes: readonly CanvasNodeLayout[],
): string | null {
  const current = nodes.find((n) => n.thread.key === currentKey);
  if (!current) return nodes[0]?.thread.key ?? null;

  const cx = current.rect.x + current.rect.w / 2;
  const cy = current.rect.y + current.rect.h / 2;

  let bestKey: string | null = null;
  let bestScore = Infinity;

  for (const n of nodes) {
    if (n.thread.key === currentKey) continue;
    const nx = n.rect.x + n.rect.w / 2;
    const ny = n.rect.y + n.rect.h / 2;
    const dx = nx - cx;
    const dy = ny - cy;

    let primary = 0;
    let ortho = 0;
    if (direction === "right") {
      if (dx <= 16) continue;
      primary = dx;
      ortho = Math.abs(dy);
    } else if (direction === "left") {
      if (dx >= -16) continue;
      primary = -dx;
      ortho = Math.abs(dy);
    } else if (direction === "down") {
      if (dy <= 16) continue;
      primary = dy;
      ortho = Math.abs(dx);
    } else {
      if (dy >= -16) continue;
      primary = -dy;
      ortho = Math.abs(dx);
    }

    const score = primary + ortho * 2.1;
    if (score < bestScore) {
      bestScore = score;
      bestKey = n.thread.key;
    }
  }
  return bestKey;
}

export function getLinkedNeighbors(
  threadKey: string,
  edges: readonly CanvasEdge[],
): string[] {
  const out: string[] = [];
  const seen = new Set<string>([threadKey]);
  for (const e of edges) {
    if (e.fromKey === threadKey && !seen.has(e.toKey)) {
      seen.add(e.toKey);
      out.push(e.toKey);
    } else if (e.toKey === threadKey && !seen.has(e.fromKey)) {
      seen.add(e.fromKey);
      out.push(e.fromKey);
    }
  }
  return out;
}

const JUMP_HINT_ALPHABET = "123456789abcdefghijkmpqrstuvwxyz";

export function rectsIntersect(a: Rect, b: Rect): boolean {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

export function pointInRect(pt: Point, r: Rect): boolean {
  return pt.x >= r.x && pt.x <= r.x + r.w && pt.y >= r.y && pt.y <= r.y + r.h;
}

const OVERLAP_PAD = 12;

function rectsOverlapPadded(a: Rect, b: Rect, pad = OVERLAP_PAD): boolean {
  return (
    a.x < b.x + b.w + pad &&
    a.x + a.w + pad > b.x &&
    a.y < b.y + b.h + pad &&
    a.y + a.h + pad > b.y
  );
}

/**
 * Given a desired frame-relative top-left point for a card and existing sibling rects inside the frame,
 * guarantees the card settles in a clean, aligned, non-overlapping slot (never stacked on top of siblings).
 */
export function resolveNonOverlappingRelPosition(
  desired: Point,
  occupied: readonly Rect[],
  w = CARD_W,
  h = CARD_H,
): Point {
  const baseX = Math.max(0, Math.round(desired.x));
  const baseY = Math.max(0, Math.round(desired.y));
  const candidate: Rect = { x: baseX, y: baseY, w, h };
  if (!occupied.some((r) => rectsOverlapPadded(candidate, r))) {
    return { x: baseX, y: baseY };
  }

  // Spiral search across clean aligned column/row slots nearest to the desired point
  const stepX = Math.max(CARD_W, w) + CARD_GRID_GAP_X;
  const stepY = Math.max(CARD_H, h) + CARD_GAP_Y;
  const targetCol = Math.max(0, Math.round(baseX / stepX));
  const targetRow = Math.max(0, Math.round(baseY / stepY));

  let best: Point | null = null;
  let bestDist = Infinity;
  for (let radius = 0; radius <= 8; radius++) {
    for (let dc = -radius; dc <= radius; dc++) {
      for (let dr = -radius; dr <= radius; dr++) {
        if (radius > 0 && Math.abs(dc) !== radius && Math.abs(dr) !== radius) continue;
        const c = targetCol + dc;
        const r = targetRow + dr;
        if (c < 0 || r < 0) continue;
        const px = c * stepX;
        const py = r * stepY;
        const test: Rect = { x: px, y: py, w, h };
        if (!occupied.some((o) => rectsOverlapPadded(test, o))) {
          const dist = Math.hypot(px - baseX, py - baseY);
          if (dist < bestDist) {
            bestDist = dist;
            best = { x: px, y: py };
          }
        }
      }
    }
    if (best) return best;
  }

  // Fallback below all existing cards
  const maxY = occupied.reduce((m, r) => Math.max(m, r.y + r.h), 0);
  return { x: 0, y: maxY + CARD_GAP_Y };
}

/**
 * Figma / Keynote-style magnetic alignment snapping while dragging a card.
 * Snaps to sibling edges, centers, standard card gaps, frame inner padding, and falls back to the 22px dot grid.
 */
export function computeSmartSnap(params: {
  rawX: number;
  rawY: number;
  w?: number;
  h?: number;
  siblings: readonly Rect[];
  frameRect?: Rect | null;
  threshold?: number;
  bypass?: boolean;
}): { x: number; y: number; guides: SnapGuide[] } {
  const { rawX, rawY, w = CARD_W, h = CARD_H, siblings, frameRect, threshold = 11, bypass = false } = params;
  if (bypass) {
    return { x: Math.round(rawX), y: Math.round(rawY), guides: [] };
  }

  let bestX = rawX;
  let bestDx = threshold + 1;
  let guideX: SnapGuide | null = null;

  let bestY = rawY;
  let bestDy = threshold + 1;
  let guideY: SnapGuide | null = null;

  const tryX = (targetX: number, lineX: number, spanFrom: number, spanTo: number) => {
    const d = Math.abs(targetX - rawX);
    if (d < bestDx) {
      bestDx = d;
      bestX = targetX;
      guideX = {
        axis: "x",
        pos: lineX,
        from: Math.min(spanFrom, rawY) - 16,
        to: Math.max(spanTo, rawY + h) + 16,
      };
    }
  };

  const tryY = (targetY: number, lineY: number, spanFrom: number, spanTo: number) => {
    const d = Math.abs(targetY - rawY);
    if (d < bestDy) {
      bestDy = d;
      bestY = targetY;
      guideY = {
        axis: "y",
        pos: lineY,
        from: Math.min(spanFrom, rawX) - 16,
        to: Math.max(spanTo, rawX + w) + 16,
      };
    }
  };

  if (frameRect) {
    const innerLeft = frameRect.x + FRAME_PAD_X;
    const innerTop = frameRect.y + FRAME_PAD_TOP;
    tryX(innerLeft, innerLeft, frameRect.y + FRAME_PAD_TOP, frameRect.y + frameRect.h);
    tryY(innerTop, innerTop, frameRect.x + FRAME_PAD_X, frameRect.x + frameRect.w);
  }

  for (const s of siblings) {
    // Vertical alignment guides (X axis): left, center, right, plus standard column gaps
    tryX(s.x, s.x, s.y, s.y + s.h);
    tryX(s.x + s.w / 2 - w / 2, s.x + s.w / 2, s.y, s.y + s.h);
    tryX(s.x + s.w - w, s.x + s.w, s.y, s.y + s.h);
    tryX(s.x + s.w + CARD_GRID_GAP_X, s.x + s.w + CARD_GRID_GAP_X, s.y, s.y + s.h);
    tryX(s.x - CARD_GRID_GAP_X - w, s.x - CARD_GRID_GAP_X, s.y, s.y + s.h);
    tryX(s.x + s.w + CARD_GAP_X, s.x + s.w + CARD_GAP_X, s.y, s.y + s.h);
    tryX(s.x - CARD_GAP_X - w, s.x - CARD_GAP_X, s.y, s.y + s.h);

    // Horizontal alignment guides (Y axis): top, middle, bottom, plus standard row gaps
    tryY(s.y, s.y, s.x, s.x + s.w);
    tryY(s.y + s.h / 2 - h / 2, s.y + s.h / 2, s.x, s.x + s.w);
    tryY(s.y + s.h - h, s.y + s.h, s.x, s.x + s.w);
    tryY(s.y + s.h + CARD_GAP_Y, s.y + s.h + CARD_GAP_Y, s.x, s.x + s.w);
    tryY(s.y - CARD_GAP_Y - h, s.y - CARD_GAP_Y, s.x, s.x + s.w);
  }

  // Soft 22px dot-grid snap fallback on any axis without a magnetic sibling hit
  if (!guideX) {
    const base = frameRect ? frameRect.x + FRAME_PAD_X : 0;
    bestX = base + Math.round((rawX - base) / GRID_SNAP_PX) * GRID_SNAP_PX;
  }
  if (!guideY) {
    const base = frameRect ? frameRect.y + FRAME_PAD_TOP : 0;
    bestY = base + Math.round((rawY - base) / GRID_SNAP_PX) * GRID_SNAP_PX;
  }

  const guides: SnapGuide[] = [];
  if (guideX) guides.push(guideX);
  if (guideY) guides.push(guideY);
  return { x: Math.round(bestX), y: Math.round(bestY), guides };
}

export function buildJumpHintMap(nodes: readonly CanvasNodeLayout[]): {
  keyToHint: Map<string, string>;
  hintToKey: Map<string, string>;
} {
  const keyToHint = new Map<string, string>();
  const hintToKey = new Map<string, string>();
  // Sort visually top-to-bottom, left-to-right so jump hints feel natural
  const sorted = [...nodes].sort((a, b) => {
    const rowDiff = Math.round(a.rect.y / 60) - Math.round(b.rect.y / 60);
    if (rowDiff !== 0) return rowDiff;
    return a.rect.x - b.rect.x;
  });
  sorted.forEach((node, idx) => {
    const hint = JUMP_HINT_ALPHABET[idx];
    if (!hint) return;
    keyToHint.set(node.thread.key, hint);
    hintToKey.set(hint, node.thread.key);
  });
  return { keyToHint, hintToKey };
}

export interface CanvasCamera {
  x: number;
  y: number;
  zoom: number;
}

export interface CanvasWheelInput {
  deltaX: number;
  deltaY: number;
  deltaMode: number;
  ctrlKey: boolean;
  metaKey: boolean;
  shiftKey: boolean;
  /** Cursor X relative to stage left edge (px). */
  cursorX: number;
  /** Cursor Y relative to stage top edge (px). */
  cursorY: number;
  /** Stage viewport height (px), used only when deltaMode === DOM_DELTA_PAGE (2). */
  viewportHeight: number;
}

export const CANVAS_MIN_ZOOM = 0.28;
export const CANVAS_MOBILE_MIN_ZOOM = 0.2;
export const CANVAS_MAX_ZOOM = 2.2;

export interface CanvasPinchInput {
  /** Previous midpoint X relative to stage left edge (px). */
  prevMidX: number;
  /** Previous midpoint Y relative to stage top edge (px). */
  prevMidY: number;
  /** Current midpoint X relative to stage left edge (px). */
  nextMidX: number;
  /** Current midpoint Y relative to stage top edge (px). */
  nextMidY: number;
  /** Previous Euclidean distance between the two touch pointers (px). */
  prevDistance: number;
  /** Current Euclidean distance between the two touch pointers (px). */
  nextDistance: number;
  minZoom?: number;
  maxZoom?: number;
}

/**
 * Computes the next canvas camera state for a two-finger touch pinch + pan gesture:
 * - Scales zoom proportionally to finger distance change, clamped to [minZoom, maxZoom].
 * - Keeps the world point under the previous midpoint locked under the new midpoint so
 *   simultaneous pinch-to-zoom and two-finger panning feel natively anchored.
 */
export function applyCanvasPinchCamera(
  prev: CanvasCamera,
  input: CanvasPinchInput,
): CanvasCamera {
  const minZoom = input.minZoom ?? CANVAS_MOBILE_MIN_ZOOM;
  const maxZoom = input.maxZoom ?? CANVAS_MAX_ZOOM;
  const worldX = (input.prevMidX - prev.x) / prev.zoom;
  const worldY = (input.prevMidY - prev.y) / prev.zoom;

  const canScale = input.prevDistance >= 8 && input.nextDistance >= 8;
  const rawZoom = canScale ? prev.zoom * (input.nextDistance / input.prevDistance) : prev.zoom;
  const nextZoom = Math.max(minZoom, Math.min(maxZoom, rawZoom));

  return {
    zoom: nextZoom,
    x: input.nextMidX - worldX * nextZoom,
    y: input.nextMidY - worldY * nextZoom,
  };
}

/**
 * Picks the highest-priority district/island to auto-focus on mobile open:
 * 1. Most threads waiting for approval / input
 * 2. Most actively working threads
 * 3. Most recently active thread
 */
export function pickPriorityFrame(
  frames: readonly CanvasFrame[],
  nodeByKey: ReadonlyMap<string, CanvasNodeLayout>,
): CanvasFrame | null {
  if (frames.length === 0) return null;
  let best: CanvasFrame = frames[0]!;
  let bestScore = -1;
  let bestUpdated = -1;

  for (const frame of frames) {
    let approvals = 0;
    let working = 0;
    let maxUpdated = 0;
    for (const key of frame.threadKeys) {
      const node = nodeByKey.get(key);
      if (!node) continue;
      if (node.thread.hasPendingApproval) approvals += 1;
      if (node.thread.status === "working") working += 1;
      if (node.thread.updatedAtMs > maxUpdated) maxUpdated = node.thread.updatedAtMs;
    }
    const isThreadFrame = frame.kind !== "subscriptions";
    const nonEmptyBonus = isThreadFrame ? (frame.threadKeys.length > 0 ? 10 : 1) : 0;
    const score = approvals * 10_000 + working * 100 + nonEmptyBonus;
    if (score > bestScore || (score === bestScore && maxUpdated > bestUpdated)) {
      best = frame;
      bestScore = score;
      bestUpdated = maxUpdated;
    }
  }
  return best;
}

/**
 * Computes the next canvas camera state for a wheel/trackpad gesture:
 * - Pinch-to-zoom (`ctrlKey`) or `Ctrl`/`Cmd`+scroll zooms smoothly toward the cursor.
 * - Two-finger swipe / plain scroll pans in 2D (`x -= dx`, `y -= dy`), including diagonals.
 * - `Shift` + vertical-only scroll pans horizontally (for 1D mouse wheels).
 */
export function applyCanvasWheelCamera(
  prev: CanvasCamera,
  input: CanvasWheelInput,
): CanvasCamera {
  const unitScale =
    input.deltaMode === 1
      ? 16
      : input.deltaMode === 2
        ? Math.max(input.viewportHeight * 0.85, 400)
        : 1;
  const dx = input.deltaX * unitScale;
  const dy = input.deltaY * unitScale;

  if (input.ctrlKey || input.metaKey) {
    const clampedDy = Math.max(-120, Math.min(120, dy));
    const factor = Math.exp(-clampedDy * 0.008);
    const nextZoom = Math.max(CANVAS_MIN_ZOOM, Math.min(CANVAS_MAX_ZOOM, prev.zoom * factor));
    const scale = nextZoom / prev.zoom;
    return {
      zoom: nextZoom,
      x: input.cursorX - (input.cursorX - prev.x) * scale,
      y: input.cursorY - (input.cursorY - prev.y) * scale,
    };
  }

  if (input.shiftKey && dx === 0 && dy !== 0) {
    return { ...prev, x: prev.x - dy };
  }

  return {
    ...prev,
    x: prev.x - dx,
    y: prev.y - dy,
  };
}
