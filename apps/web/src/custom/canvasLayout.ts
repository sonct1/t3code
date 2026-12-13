import type { CustomEnvironmentItem, CustomGroup, CustomThreadItem, CustomThreadLink } from "./types";

export type CanvasLayoutMode = "groups" | "projects" | "machines";
export type CanvasScope = "live" | "24h" | "7d" | "all";

export const CARD_W = 264;
export const CARD_H = 104;
const CARD_GAP_X = 64;
const CARD_GAP_Y = 22;
const FRAME_PAD_X = 24;
const FRAME_PAD_TOP = 54;
const FRAME_PAD_BOTTOM = 24;
const FRAME_GAP_X = 48;
const FRAME_GAP_Y = 44;

export interface Point {
  x: number;
  y: number;
}

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface CanvasStickyNote {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  title: string;
  text: string;
}

export interface CanvasWebPreview {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  url: string;
}

export interface CanvasPersistedState {
  mode: CanvasLayoutMode;
  scope: CanvasScope;
  pinnedSpots: Record<CanvasLayoutMode, Record<string, Point>>;
  collapsedFrames: Record<string, boolean>;
  notes: CanvasStickyNote[];
  previews: CanvasWebPreview[];
}

export const CANVAS_STORAGE_KEY = "t3code:custom-canvas:v1";

export function loadCanvasState(): CanvasPersistedState {
  const fallback: CanvasPersistedState = {
    mode: "groups",
    scope: "live",
    pinnedSpots: { groups: {}, projects: {}, machines: {} },
    collapsedFrames: {},
    notes: [],
    previews: [],
  };
  try {
    const raw = window.localStorage.getItem(CANVAS_STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<CanvasPersistedState>;
    return {
      mode:
        parsed.mode === "groups" || parsed.mode === "projects" || parsed.mode === "machines"
          ? parsed.mode
          : "groups",
      scope:
        parsed.scope === "live" ||
        parsed.scope === "24h" ||
        parsed.scope === "7d" ||
        parsed.scope === "all"
          ? parsed.scope
          : "live",
      pinnedSpots: {
        groups: parsed.pinnedSpots?.groups ?? {},
        projects: parsed.pinnedSpots?.projects ?? {},
        machines: parsed.pinnedSpots?.machines ?? {},
      },
      collapsedFrames: parsed.collapsedFrames ?? {},
      notes: Array.isArray(parsed.notes) ? parsed.notes : [],
      previews: Array.isArray(parsed.previews) ? parsed.previews : [],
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
  kind: "group" | "project" | "machine";
  groupId?: string | null;
  environmentId?: string;
  projectId?: string;
  threadKeys: string[];
  rect: Rect;
  collapsed: boolean;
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
  kind: "group" | "project" | "machine";
  groupId?: string | null;
  environmentId?: string;
  projectId?: string;
  threads: CustomThreadItem[];
}

/**
 * Lay out threads inside a bucket in a clean left-to-right hub-and-spoke tree
 * (parents/hubs on the left, linked children/spokes fanning to the right).
 */
function layoutBucketThreads(
  threads: readonly CustomThreadItem[],
  edges: readonly CanvasEdge[],
): Map<string, Point> {
  const localKeys = new Set(threads.map((t) => t.key));
  const childrenMap = new Map<string, string[]>();
  const hasLocalParent = new Set<string>();

  // Prefer directed parent->child / branch edges first, then conceptual hubs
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

  // Also connect conceptual edges into the tree when target has no parent yet (preventing cycles)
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
  // If every node was in a cycle, fall back to the newest thread as root
  if (roots.length === 0 && threads.length > 0) {
    roots.push(threads[0]!);
  }

  const positions = new Map<string, Point>();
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

  // If a bucket has many flat root cards (no tree depth > 0), wrap into a 2-column grid to avoid overly tall strips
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
        x: col * (CARD_W + 24),
        y: row * (CARD_H + CARD_GAP_Y),
      });
    });
  }

  return positions;
}

export function computeCanvasLayout(params: {
  mode: CanvasLayoutMode;
  visibleThreads: readonly CustomThreadItem[];
  groups: readonly CustomGroup[];
  environments: readonly CustomEnvironmentItem[];
  groupOfThread: Map<string, string>;
  parentByThreadKey: Record<string, string>;
  threadLinks: readonly CustomThreadLink[];
  pinnedSpots: Record<string, Point>;
  collapsedFrames: Record<string, boolean>;
}): CanvasLayoutResult {
  const {
    mode,
    visibleThreads,
    groups,
    environments,
    groupOfThread,
    parentByThreadKey,
    threadLinks,
    pinnedSpots,
    collapsedFrames,
  } = params;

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
      const list = byGroup.get(g.id);
      if (!list || list.length === 0) continue;
      buckets.push({
        id: `grp:${g.id}`,
        title: g.name,
        subtitle: `${list.length} ${list.length === 1 ? "thread" : "threads"}`,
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

  const frames: CanvasFrame[] = [];
  const nodes: CanvasNodeLayout[] = [];
  const nodeByKey = new Map<string, CanvasNodeLayout>();

  // Pack frames into a balanced 2-column masonry flow
  const colCount = buckets.length >= 2 ? 2 : 1;
  const colY = Array.from({ length: colCount }, () => 40);
  const colWidths = Array.from({ length: colCount }, () => 0);

  // Precompute internal layouts to size each frame accurately
  const precomputed = buckets.map((bucket) => {
    const collapsed = Boolean(collapsedFrames[bucket.id]);
    const relPositions = collapsed ? new Map<string, Point>() : layoutBucketThreads(bucket.threads, edges);
    let maxX = CARD_W;
    let maxY = CARD_H;
    for (const p of relPositions.values()) {
      maxX = Math.max(maxX, p.x + CARD_W);
      maxY = Math.max(maxY, p.y + CARD_H);
    }
    const w = collapsed ? 280 : maxX + FRAME_PAD_X * 2;
    const h = collapsed ? 46 : maxY + FRAME_PAD_TOP + FRAME_PAD_BOTTOM;
    return { bucket, collapsed, relPositions, w, h };
  });

  // First pass: assign columns greedily to the shortest column
  const colAssignments: number[] = [];
  for (const item of precomputed) {
    let bestCol = 0;
    for (let c = 1; c < colCount; c++) {
      if (colY[c]! < colY[bestCol]!) bestCol = c;
    }
    colAssignments.push(bestCol);
    colWidths[bestCol] = Math.max(colWidths[bestCol]!, item.w);
    colY[bestCol] = colY[bestCol]! + item.h + FRAME_GAP_Y;
  }

  // Second pass: compute concrete x, y coordinates per column
  const colX: number[] = [40];
  for (let c = 1; c < colCount; c++) {
    colX.push(colX[c - 1]! + colWidths[c - 1]! + FRAME_GAP_X);
  }
  const curY = Array.from({ length: colCount }, () => 40);

  precomputed.forEach((item, idx) => {
    const col = colAssignments[idx]!;
    const fx = colX[col]!;
    const fy = curY[col]!;
    curY[col] = fy + item.h + FRAME_GAP_Y;

    let minNodeX = fx + FRAME_PAD_X;
    let minNodeY = fy + FRAME_PAD_TOP;
    let maxNodeX = fx + item.w - FRAME_PAD_X;
    let maxNodeY = fy + item.h - FRAME_PAD_BOTTOM;

    if (!item.collapsed) {
      let hasAnyNode = false;
      for (const thread of item.bucket.threads) {
        const rel = item.relPositions.get(thread.key) ?? { x: 0, y: 0 };
        const pinned = pinnedSpots[thread.key];
        const nx = pinned ? pinned.x : fx + FRAME_PAD_X + rel.x;
        const ny = pinned ? pinned.y : fy + FRAME_PAD_TOP + rel.y;
        const rect: Rect = { x: nx, y: ny, w: CARD_W, h: CARD_H };
        const layoutNode: CanvasNodeLayout = {
          thread,
          rect,
          pinned: Boolean(pinned),
          frameId: item.bucket.id,
        };
        nodes.push(layoutNode);
        nodeByKey.set(thread.key, layoutNode);

        if (!pinned) {
          if (!hasAnyNode) {
            minNodeX = nx;
            minNodeY = ny;
            maxNodeX = nx + CARD_W;
            maxNodeY = ny + CARD_H;
            hasAnyNode = true;
          } else {
            minNodeX = Math.min(minNodeX, nx);
            minNodeY = Math.min(minNodeY, ny);
            maxNodeX = Math.max(maxNodeX, nx + CARD_W);
            maxNodeY = Math.max(maxNodeY, ny + CARD_H);
          }
        }
      }
    }

    const frameRect: Rect = item.collapsed
      ? { x: fx, y: fy, w: item.w, h: item.h }
      : {
          x: Math.min(fx, minNodeX - FRAME_PAD_X),
          y: Math.min(fy, minNodeY - FRAME_PAD_TOP),
          w: Math.max(item.w, maxNodeX + FRAME_PAD_X - Math.min(fx, minNodeX - FRAME_PAD_X)),
          h: Math.max(item.h, maxNodeY + FRAME_PAD_BOTTOM - Math.min(fy, minNodeY - FRAME_PAD_TOP)),
        };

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
      threadKeys: item.bucket.threads.map((t) => t.key),
      rect: frameRect,
      collapsed: item.collapsed,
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
