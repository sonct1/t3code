import type { CSSProperties } from "react";

import type { CustomSidebarFilters, CustomThreadStatus, TimeWindowFilter } from "./types";

const PRESET_TIME_WINDOW_MS: Record<Exclude<TimeWindowFilter, "all" | "custom">, number> = {
  "1h": 60 * 60_000,
  "6h": 6 * 60 * 60_000,
  "24h": 24 * 60 * 60_000,
  "7d": 7 * 24 * 60 * 60_000,
};

const VALID_STATUSES = new Set<CustomThreadStatus>(["working", "idle", "settled", "archived"]);

export const DEFAULT_CUSTOM_FILTERS: CustomSidebarFilters = {
  query: "",
  environmentId: "all",
  projectId: "all",
  groupId: "all",
  labelId: "all",
  statuses: [],
  timeWindow: "all",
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

export function matchesStatusFilter(
  status: CustomThreadStatus,
  statuses: readonly CustomThreadStatus[],
): boolean {
  return statuses.length === 0 || statuses.includes(status);
}

export function normalizeFilters(
  raw: (Partial<CustomSidebarFilters> & { status?: string }) | undefined | null,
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
  const timeWindow: TimeWindowFilter =
    raw.timeWindow === "1h" ||
    raw.timeWindow === "6h" ||
    raw.timeWindow === "24h" ||
    raw.timeWindow === "7d" ||
    raw.timeWindow === "custom"
      ? raw.timeWindow
      : "all";
  return {
    query: typeof raw.query === "string" ? raw.query : "",
    environmentId: typeof raw.environmentId === "string" ? raw.environmentId : "all",
    projectId: typeof raw.projectId === "string" ? raw.projectId : "all",
    groupId: typeof raw.groupId === "string" ? raw.groupId : "all",
    labelId: typeof raw.labelId === "string" ? raw.labelId : "all",
    statuses,
    timeWindow,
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
      backgroundColor: "rgba(100, 116, 139, 0.14)",
      borderLeft: "3px solid #64748b",
    };
  }
  const [r, g, b] = rgb;
  return {
    backgroundColor: `rgba(${r}, ${g}, ${b}, 0.16)`,
    borderLeft: `3px solid rgb(${r}, ${g}, ${b})`,
    borderBottom: `1px solid rgba(${r}, ${g}, ${b}, 0.24)`,
  };
}

export function getGroupContainerStyle(hexColor: string): CSSProperties {
  const rgb = parseHexRgb(hexColor);
  if (!rgb) return {};
  const [r, g, b] = rgb;
  return {
    borderColor: `rgba(${r}, ${g}, ${b}, 0.26)`,
  };
}
