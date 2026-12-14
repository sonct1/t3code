import * as DateTime from "effect/DateTime";
import type { CSSProperties } from "react";

import type {
  CustomGroup,
  CustomSidebarFilters,
  CustomThreadItem,
  CustomThreadStatus,
  TimeDirection,
  TimeWindowFilter,
} from "./types";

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
