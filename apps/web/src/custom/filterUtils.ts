import * as DateTime from "effect/DateTime";
import type { CSSProperties } from "react";

import type {
  CustomGroup,
  CustomSidebarFilters,
  CustomThreadItem,
  CustomThreadLink,
  CustomThreadStatus,
  TimeDirection,
  TimeWindowFilter,
} from "./types";

export interface ThreadStatusInput {
  readonly archivedAt?: string | null | undefined;
  readonly settledOverride?: "settled" | "active" | null | undefined;
  readonly settledAt?: string | null | undefined;
  readonly remoteWorking?: boolean | null | undefined;
  readonly runningSubagentCount?: number | null | undefined;
  readonly latestRun?: {
    readonly status?: string | null | undefined;
  } | null | undefined;
}

/**
 * Derives a custom UI thread status from a real T3 Code thread shell.
 * Matches upstream precedence: archived > settled > working > idle, so a settled
 * thread never leaks into Working/Idle filters even if stale run/subagent flags exist.
 */
export function deriveCustomThreadStatus(shell: ThreadStatusInput): CustomThreadStatus {
  if (shell.archivedAt) return "archived";
  if (
    shell.settledOverride === "settled" ||
    (Boolean(shell.settledAt) && shell.settledOverride !== "active")
  ) {
    return "settled";
  }
  const runState = shell.latestRun?.status;
  const isWorking =
    shell.remoteWorking === true ||
    runState === "running" ||
    runState === "starting" ||
    runState === "preparing" ||
    runState === "queued" ||
    (shell.runningSubagentCount ?? 0) > 0;
  if (isWorking) return "working";
  return "idle";
}

export interface ThreadActivityTimestampInput {
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly latestUserMessageAt?: string | null | undefined;
  readonly latestUserAuthoredMessageAt?: string | null | undefined;
  readonly pendingUserInputAt?: string | null | undefined;
  readonly latestRun?: {
    readonly requestedAt?: string | null | undefined;
    readonly startedAt?: string | null | undefined;
    readonly completedAt?: string | null | undefined;
  } | null | undefined;
  readonly runtime?: {
    readonly activityStartedAt?: string | null | undefined;
  } | null | undefined;
  readonly source?: {
    readonly latestRunCompletedAt?: DateTime.Utc | null | undefined;
    readonly latestVisibleMessage?: {
      readonly updatedAt: DateTime.Utc;
    } | null | undefined;
    readonly pendingRuntimeRequest?: {
      readonly createdAt: DateTime.Utc;
    } | null | undefined;
  } | null | undefined;
}

function parseTimestampMs(value: string | DateTime.Utc | null | undefined): number | null {
  if (value == null) return null;
  if (typeof value === "string") {
    const ms = Date.parse(value);
    return Number.isFinite(ms) ? ms : null;
  }
  const ms = DateTime.toEpochMillis(value);
  return Number.isFinite(ms) ? ms : null;
}

/**
 * Resolves a thread's last real user or agent activity timestamp in epoch ms.
 * Ignores shell `updatedAt`, which server-side metadata mutations (auto-settle,
 * settle, archive, snooze, pin, reorder) bump to `now` without any real activity.
 * Falls back to `createdAt` for brand-new threads with no messages or runs yet.
 */
export function resolveThreadActivityMs(
  shell: ThreadActivityTimestampInput,
  fallbackNowMs = Date.now(),
): number {
  // On older servers that omit `source.latestRunCompletedAt`, presentThreadShell fills
  // `latestRun.completedAt` with `updatedAt`. Only trust `completedAt` when the server
  // explicitly provided it (or when `source` is absent in unit tests / synthetic shells).
  const hasExplicitCompletedAt =
    shell.source === undefined ||
    shell.source === null ||
    shell.source.latestRunCompletedAt !== undefined;
  const runCompletedAt = hasExplicitCompletedAt
    ? (shell.source?.latestRunCompletedAt ?? shell.latestRun?.completedAt)
    : null;

  const candidates: Array<string | DateTime.Utc | null | undefined> = [
    shell.latestUserMessageAt,
    shell.latestUserAuthoredMessageAt,
    shell.latestRun?.requestedAt,
    shell.latestRun?.startedAt,
    runCompletedAt,
    shell.runtime?.activityStartedAt,
    shell.source?.latestVisibleMessage?.updatedAt,
    shell.pendingUserInputAt,
    shell.source?.pendingRuntimeRequest?.createdAt,
  ];

  let latestMs: number | null = null;
  for (const candidate of candidates) {
    const ms = parseTimestampMs(candidate);
    if (ms !== null && (latestMs === null || ms > latestMs)) {
      latestMs = ms;
    }
  }
  if (latestMs !== null) return latestMs;

  return parseTimestampMs(shell.createdAt) ?? parseTimestampMs(shell.updatedAt) ?? fallbackNowMs;
}

const PRESET_TIME_WINDOW_MS: Record<Exclude<TimeWindowFilter, "all" | "custom">, number> = {
  "1h": 60 * 60_000,
  "6h": 6 * 60 * 60_000,
  "24h": 24 * 60 * 60_000,
  "7d": 7 * 24 * 60 * 60_000,
};

const VALID_STATUSES = new Set<CustomThreadStatus>(["working", "idle", "settled", "archived"]);

export const DEFAULT_CUSTOM_FILTERS: CustomSidebarFilters = {
  query: "",
  environmentIds: [],
  projectIds: [],
  groupIds: [],
  labelIds: [],
  statuses: [],
  timeWindow: "all",
  timeDirection: "within",
  customHours: "",
};

/**
 * Parses a custom duration string into milliseconds.
 * Bare numbers default to hours ("3" -> 3h). Supports optional m/h/d suffix ("30m", "12h", "3d").
 */
export function parseCustomDurationMs(raw: string): number | null {
  const trimmed = raw.trim().toLowerCase();
  if (!trimmed) return null;
  const match = /^(\d+(?:\.\d+)?)\s*(m|min|mins|h|hr|hrs|d|day|days)?$/.exec(trimmed);
  if (!match) return null;
  const value = Number.parseFloat(match[1] ?? "");
  if (!Number.isFinite(value) || value <= 0) return null;
  const unit = match[2] ?? "h";
  if (unit.startsWith("m")) return value * 60_000;
  if (unit.startsWith("d")) return value * 24 * 60 * 60_000;
  return value * 60 * 60_000;
}

export function resolveTimeWindowMs(
  timeWindow: TimeWindowFilter,
  customHours: string,
): number | null {
  if (timeWindow === "all") return null;
  if (timeWindow === "custom") return parseCustomDurationMs(customHours);
  return PRESET_TIME_WINDOW_MS[timeWindow] ?? null;
}

export function matchesTimeWindow(
  activityAtMs: number,
  timeWindow: TimeWindowFilter,
  customHours: string,
  timeDirection: TimeDirection,
  nowMs = Date.now(),
  isWorking = false,
): boolean {
  const windowMs = resolveTimeWindowMs(timeWindow, customHours);
  if (windowMs === null) return true;
  const effectiveMs = isWorking ? nowMs : activityAtMs;
  const cutoff = nowMs - windowMs;
  return timeDirection === "older" ? effectiveMs <= cutoff : effectiveMs >= cutoff;
}

export function formatTimeFilterChip(
  timeWindow: TimeWindowFilter,
  customHours: string,
  timeDirection: TimeDirection,
): string {
  const unitLabel =
    timeWindow === "custom"
      ? `${customHours.trim()}${/^\d+(\.\d+)?$/.test(customHours.trim()) ? "h" : ""}`
      : timeWindow;
  return timeDirection === "older" ? `older than ${unitLabel}` : `last ${unitLabel}`;
}

export interface BulkEligibilityResult {
  eligible: CustomThreadItem[];
  skippedPinned: number;
  skippedWorking: number;
  skippedAlready: number;
}

/**
 * Filters a candidate list of threads for bulk Settle / Archive.
 * Offline environments are INCLUDED (T3 Code queues triage outbox actions).
 * Pinned threads, working/needs-approval threads, parents with working children,
 * and threads already in the target state are excluded.
 */
export function filterBulkEligibleThreads(
  candidates: readonly CustomThreadItem[],
  action: "settle" | "archive",
  parentsWithWorkingChild: ReadonlySet<string>,
): BulkEligibilityResult {
  const eligible: CustomThreadItem[] = [];
  let skippedPinned = 0;
  let skippedWorking = 0;
  let skippedAlready = 0;

  for (const t of candidates) {
    if (t.pinned) {
      skippedPinned++;
      continue;
    }
    if (t.status === "working" || t.hasPendingApproval || parentsWithWorkingChild.has(t.key)) {
      skippedWorking++;
      continue;
    }
    if (action === "settle" && (t.status === "settled" || t.status === "archived")) {
      skippedAlready++;
      continue;
    }
    if (action === "archive" && t.status === "archived") {
      skippedAlready++;
      continue;
    }
    eligible.push(t);
  }
  return { eligible, skippedPinned, skippedWorking, skippedAlready };
}

export function matchesStatusFilter(
  status: CustomThreadStatus,
  statuses: readonly CustomThreadStatus[],
): boolean {
  return statuses.length === 0 || statuses.includes(status);
}

/**
 * Enforces the active status filter. When `statuses` is empty ("All"),
 * archived threads remain hidden while working, idle, and settled threads pass.
 * When `statuses` is non-empty, only explicitly selected statuses pass.
 */
export function passesStatusConstraint(
  status: CustomThreadStatus,
  statuses: readonly CustomThreadStatus[],
): boolean {
  if (statuses.length === 0) return status !== "archived";
  return statuses.includes(status);
}

export function cloneCustomFilters(filters: CustomSidebarFilters): CustomSidebarFilters {
  return {
    ...filters,
    environmentIds: [...filters.environmentIds],
    projectIds: [...filters.projectIds],
    groupIds: [...filters.groupIds],
    labelIds: [...filters.labelIds],
    statuses: [...filters.statuses],
  };
}

export interface SidebarVisibleKeysInput {
  readonly allThreads: readonly CustomThreadItem[];
  readonly statuses: readonly CustomThreadStatus[];
  readonly effectiveParentOf: ReadonlyMap<string, string>;
  readonly excludedKeys: ReadonlySet<string>;
  readonly matchesFilter: (thread: CustomThreadItem) => boolean;
}

/**
 * Computes the set of thread keys visible in the custom sidebar.
 * Retains ancestors of matching children only when the ancestor itself obeys
 * the active status constraint (preventing settled/archived parents from leaking
 * into e.g. `working + idle` views).
 */
export function collectVisibleSidebarThreadKeys(input: SidebarVisibleKeysInput): Set<string> {
  const { allThreads, statuses, effectiveParentOf, excludedKeys, matchesFilter } = input;
  const threadByKey = new Map(allThreads.map((t) => [t.key, t]));
  const directlyMatching = new Set<string>();
  for (const t of allThreads) {
    if (!excludedKeys.has(t.key) && matchesFilter(t)) {
      directlyMatching.add(t.key);
    }
  }
  const visible = new Set<string>(directlyMatching);
  for (const k of directlyMatching) {
    const seen = new Set<string>([k]);
    let cur = effectiveParentOf.get(k);
    while (cur && !seen.has(cur)) {
      seen.add(cur);
      if (excludedKeys.has(cur)) break;
      const parent = threadByKey.get(cur);
      if (!parent || !passesStatusConstraint(parent.status, statuses)) break;
      visible.add(cur);
      cur = effectiveParentOf.get(cur);
    }
  }
  return visible;
}

/**
 * A visible thread is rendered as a top-level root row whenever it has no parent
 * or its parent is currently filtered out (promoting matching children whose
 * settled/archived parent is hidden).
 */
export function isVisibleSidebarRoot(
  threadKey: string,
  effectiveParentOf: ReadonlyMap<string, string>,
  visibleKeySet: ReadonlySet<string>,
): boolean {
  const parentKey = effectiveParentOf.get(threadKey);
  return !parentKey || !visibleKeySet.has(parentKey);
}

export interface CanvasVisibleThreadsInput {
  readonly allThreads: readonly CustomThreadItem[];
  readonly activeFilters: CustomSidebarFilters;
  readonly liveOnly: boolean;
  readonly activePinnedSpots: Readonly<Record<string, unknown>>;
  readonly pinnedShelfKeys: readonly string[];
  readonly attachedOwnerKeys: ReadonlySet<string>;
  readonly groups: readonly CustomGroup[];
  readonly groupOfThread: ReadonlyMap<string, string>;
  readonly effectiveLabelsOfThread: ReadonlyMap<string, readonly string[]>;
  readonly parentByThreadKey: Readonly<Record<string, string>>;
  readonly threadLinks: readonly CustomThreadLink[];
  readonly nowMs?: number;
}

/**
 * Computes Fleet Canvas visible threads and bottom-shelf threads with strict
 * status-filter enforcement: threads excluded by `activeFilters.statuses`
 * (such as settled threads when viewing `working + idle`) never leak onto the
 * canvas via dragged coordinates (`activePinnedSpots`), shelf pins, attached
 * notes/terminals/panels, parent hierarchy, or `threadLinks`.
 */
export function computeCanvasVisibleThreadSets(input: CanvasVisibleThreadsInput): {
  visibleThreads: CustomThreadItem[];
  shelfThreads: CustomThreadItem[];
} {
  const {
    allThreads,
    activeFilters,
    liveOnly,
    activePinnedSpots,
    pinnedShelfKeys,
    attachedOwnerKeys,
    groups,
    groupOfThread,
    effectiveLabelsOfThread,
    parentByThreadKey,
    threadLinks,
    nowMs = Date.now(),
  } = input;

  const q = activeFilters.query.trim().toLowerCase();
  const expandedGroupIds = expandGroupFilterIds(activeFilters.groupIds, groups);
  const groupNameById = new Map(groups.map((g) => [g.id, g.name.toLowerCase()]));

  const basePool = allThreads.filter((t) =>
    passesStatusConstraint(t.status, activeFilters.statuses),
  );

  const matchesAllFilters = (t: CustomThreadItem): boolean => {
    if (
      activeFilters.environmentIds.length > 0 &&
      !activeFilters.environmentIds.includes(t.environmentId)
    ) {
      return false;
    }
    if (activeFilters.projectIds.length > 0 && !activeFilters.projectIds.includes(t.projectId)) {
      return false;
    }
    if (activeFilters.groupIds.length > 0) {
      const gid = groupOfThread.get(t.key);
      const matchUngrouped = !gid && expandedGroupIds.has("ungrouped");
      const matchGroup = Boolean(gid && expandedGroupIds.has(gid));
      if (!matchUngrouped && !matchGroup) return false;
    }
    if (activeFilters.labelIds.length > 0) {
      const tLabels = effectiveLabelsOfThread.get(t.key) ?? [];
      if (!activeFilters.labelIds.some((lid) => tLabels.includes(lid))) return false;
    }
    if (!passesStatusConstraint(t.status, activeFilters.statuses)) {
      return false;
    }
    if (liveOnly) {
      if (!(t.status === "working" || t.hasPendingApproval || t.pinned || activePinnedSpots[t.key])) {
        return false;
      }
    } else if (
      !matchesTimeWindow(
        t.updatedAtMs,
        activeFilters.timeWindow,
        activeFilters.customHours,
        activeFilters.timeDirection,
        nowMs,
        t.status === "working",
      )
    ) {
      return false;
    }
    if (q) {
      const gid = groupOfThread.get(t.key);
      const gName = gid ? (groupNameById.get(gid) ?? "") : "";
      const hit =
        t.title.toLowerCase().includes(q) ||
        t.projectName.toLowerCase().includes(q) ||
        t.environmentLabel.toLowerCase().includes(q) ||
        (t.branch?.toLowerCase().includes(q) ?? false) ||
        gName.includes(q);
      if (!hit) return false;
    }
    return true;
  };

  const pinnedShelfSet = new Set(pinnedShelfKeys);

  const seedSet = new Set<string>();
  for (const t of basePool) {
    if (matchesAllFilters(t) || pinnedShelfSet.has(t.key) || attachedOwnerKeys.has(t.key)) {
      seedSet.add(t.key);
    }
  }

  // Pull in directly linked hubs/parents that also pass the active status filter (basePool)
  const expanded = new Set<string>(seedSet);
  const poolMap = new Map(basePool.map((t) => [t.key, t]));
  for (const key of seedSet) {
    const t = poolMap.get(key);
    if (!t) continue;
    if (t.nativeParentKey && poolMap.has(t.nativeParentKey)) expanded.add(t.nativeParentKey);
    const mp = parentByThreadKey[key];
    if (mp && poolMap.has(mp)) expanded.add(mp);
  }
  for (const link of threadLinks) {
    if (seedSet.has(link.fromKey) && poolMap.has(link.toKey)) expanded.add(link.toKey);
    if (seedSet.has(link.toKey) && poolMap.has(link.fromKey)) expanded.add(link.fromKey);
  }

  const visibleThreads = basePool.filter((t) => expanded.has(t.key));
  const shelfThreads = basePool.filter(
    (t) =>
      !expanded.has(t.key) &&
      t.status !== "settled" &&
      t.status !== "archived" &&
      (activeFilters.environmentIds.length === 0 ||
        activeFilters.environmentIds.includes(t.environmentId)),
  );
  return { visibleThreads, shelfThreads };
}

export function normalizeFilters(
  raw:
    | (Partial<CustomSidebarFilters> & {
        status?: string;
        environmentId?: string;
        projectId?: string;
        groupId?: string;
        labelId?: string;
      })
    | undefined
    | null,
): CustomSidebarFilters {
  if (!raw) return { ...DEFAULT_CUSTOM_FILTERS };
  let statuses: CustomThreadStatus[] = [];
  if (Array.isArray(raw.statuses)) {
    statuses = raw.statuses.filter((s): s is CustomThreadStatus => VALID_STATUSES.has(s));
  } else if (typeof raw.status === "string" && raw.status !== "all") {
    if (VALID_STATUSES.has(raw.status as CustomThreadStatus)) {
      statuses = [raw.status as CustomThreadStatus];
    }
  }
  const toIdArray = (arr: unknown, legacySingle: unknown): string[] => {
    if (Array.isArray(arr)) {
      return arr.filter((x): x is string => typeof x === "string" && x.length > 0 && x !== "all");
    }
    if (typeof legacySingle === "string" && legacySingle.length > 0 && legacySingle !== "all") {
      return [legacySingle];
    }
    return [];
  };
  const timeWindow: TimeWindowFilter =
    raw.timeWindow === "1h" ||
    raw.timeWindow === "6h" ||
    raw.timeWindow === "24h" ||
    raw.timeWindow === "7d" ||
    raw.timeWindow === "custom"
      ? raw.timeWindow
      : "all";
  const timeDirection: TimeDirection = raw.timeDirection === "older" ? "older" : "within";
  return {
    query: typeof raw.query === "string" ? raw.query : "",
    environmentIds: toIdArray(raw.environmentIds, raw.environmentId),
    projectIds: toIdArray(raw.projectIds, raw.projectId),
    groupIds: toIdArray(raw.groupIds, raw.groupId),
    labelIds: toIdArray(raw.labelIds, raw.labelId),
    statuses,
    timeWindow,
    timeDirection,
    customHours: typeof raw.customHours === "string" ? raw.customHours : "",
  };
}

function parseHexRgb(hex: string): [number, number, number] | null {
  const clean = hex.trim().replace(/^#/, "");
  if (clean.length === 3) {
    const r = Number.parseInt(clean[0]! + clean[0]!, 16);
    const g = Number.parseInt(clean[1]! + clean[1]!, 16);
    const b = Number.parseInt(clean[2]! + clean[2]!, 16);
    return Number.isNaN(r) || Number.isNaN(g) || Number.isNaN(b) ? null : [r, g, b];
  }
  if (clean.length === 6) {
    const r = Number.parseInt(clean.slice(0, 2), 16);
    const g = Number.parseInt(clean.slice(2, 4), 16);
    const b = Number.parseInt(clean.slice(4, 6), 16);
    return Number.isNaN(r) || Number.isNaN(g) || Number.isNaN(b) ? null : [r, g, b];
  }
  return null;
}

/**
 * High-contrast, solid saturated badge style for labels (legible on both light & dark themes
 * and on active/selected rows). Darkens bright pastels so white text always pops cleanly.
 */
export function getLabelBadgeStyle(hexColor: string): CSSProperties {
  const rgb = parseHexRgb(hexColor);
  if (!rgb) {
    return {
      backgroundColor: "#334155",
      color: "#ffffff",
      borderColor: "rgba(15, 23, 42, 0.2)",
    };
  }
  const [r, g, b] = rgb;
  // Relative luminance (0..1)
  const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  // Darken bright/pastel hues so white text has strong contrast
  const factor = lum > 0.55 ? 0.58 : lum > 0.42 ? 0.72 : 0.88;
  const dr = Math.round(r * factor);
  const dg = Math.round(g * factor);
  const db = Math.round(b * factor);
  return {
    backgroundColor: `rgb(${dr}, ${dg}, ${db})`,
    color: "#ffffff",
    borderColor: `rgba(${Math.round(dr * 0.8)}, ${Math.round(dg * 0.8)}, ${Math.round(db * 0.8)}, 0.6)`,
  };
}

/**
 * Light tinted background + crisp left accent border for group headers so group
 * boundaries are immediately obvious while keeping text crisp in light and dark themes.
 */
export function getGroupHeaderStyle(hexColor: string): CSSProperties {
  const rgb = parseHexRgb(hexColor);
  if (!rgb) {
    return {
      backgroundColor: "rgba(100, 116, 139, 0.07)",
      borderLeft: "2px solid rgba(100, 116, 139, 0.65)",
    };
  }
  const [r, g, b] = rgb;
  return {
    backgroundColor: `rgba(${r}, ${g}, ${b}, 0.075)`,
    borderLeft: `2px solid rgba(${r}, ${g}, ${b}, 0.72)`,
    borderBottom: `1px solid rgba(${r}, ${g}, ${b}, 0.12)`,
  };
}

export function getGroupContainerStyle(hexColor: string): CSSProperties {
  const rgb = parseHexRgb(hexColor);
  if (!rgb) return {};
  const [r, g, b] = rgb;
  return {
    borderColor: `rgba(${r}, ${g}, ${b}, 0.14)`,
  };
}

/**
 * Matches a thread title against a group's autoMatchPatterns (case-insensitive substring,
 * or /pattern/ regex). Subgroups are checked before top-level groups so specific subgroup
 * rules (e.g. OmaFeed under Automations) win over broad parent rules.
 */
export function resolveAutoGroupId(
  thread: Pick<CustomThreadItem, "title">,
  groups: readonly CustomGroup[],
): string | null {
  const titleLower = thread.title.toLowerCase();
  const ordered = [
    ...groups.filter((g) => Boolean(g.parentGroupId)),
    ...groups.filter((g) => !g.parentGroupId),
  ];
  for (const g of ordered) {
    const patterns = g.autoMatchPatterns;
    if (!patterns || patterns.length === 0) continue;
    for (const raw of patterns) {
      const pat = raw.trim();
      if (!pat) continue;
      if (pat.startsWith("/") && pat.endsWith("/") && pat.length > 2) {
        try {
          if (new RegExp(pat.slice(1, -1), "i").test(thread.title)) return g.id;
        } catch {
          // ignore malformed regex
        }
      } else if (titleLower.includes(pat.toLowerCase())) {
        return g.id;
      }
    }
  }
  return null;
}

/**
 * Expands selected group filter ids so selecting a parent group also matches all of its subgroups.
 */
export function expandGroupFilterIds(
  selectedGroupIds: readonly string[],
  groups: readonly CustomGroup[],
): Set<string> {
  const expanded = new Set<string>(selectedGroupIds);
  for (const g of groups) {
    if (g.parentGroupId && expanded.has(g.parentGroupId)) {
      expanded.add(g.id);
    }
  }
  return expanded;
}

/**
 * Returns groups ordered cleanly for dropdowns/menus: each top-level group followed
 * immediately by its subgroups (prefixed with "↳ ").
 */
export function buildHierarchicalGroupOptions(
  groups: readonly CustomGroup[],
): Array<{ id: string; label: string; dotColor: string; isSubgroup: boolean }> {
  const topLevel = groups.filter((g) => !g.parentGroupId);
  const topIds = new Set(topLevel.map((g) => g.id));
  const byParent = new Map<string, CustomGroup[]>();
  const orphans: CustomGroup[] = [];
  for (const g of groups) {
    if (!g.parentGroupId) continue;
    if (topIds.has(g.parentGroupId)) {
      const list = byParent.get(g.parentGroupId) ?? [];
      list.push(g);
      byParent.set(g.parentGroupId, list);
    } else {
      orphans.push(g);
    }
  }
  const out: Array<{ id: string; label: string; dotColor: string; isSubgroup: boolean }> = [];
  for (const g of topLevel) {
    out.push({ id: g.id, label: g.name, dotColor: g.color, isSubgroup: false });
    for (const sub of byParent.get(g.id) ?? []) {
      out.push({ id: sub.id, label: `↳ ${sub.name}`, dotColor: sub.color, isSubgroup: true });
    }
  }
  for (const o of orphans) {
    out.push({ id: o.id, label: o.name, dotColor: o.color, isSubgroup: false });
  }
  return out;
}
