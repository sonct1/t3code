export type CustomThreadStatus = "working" | "idle" | "settled" | "archived";
export type CustomSidebarMode = "groups" | "projects" | "environments" | "stock";
/** The five Summit designs. Each one shapes the sidebar and, separately, the Home page. */
export type SummitLayout = "ridge" | "vista" | "traverse" | "drift" | "horizon";
/** Two-line thread rows, or one line each for long lists. */
export type SummitDensity = "comfortable" | "compact";
export type TimeWindowFilter = "all" | "1h" | "6h" | "24h" | "7d" | "custom";
export type TimeDirection = "within" | "older";
export type HomeWindow = "6h" | "24h" | "3d" | "all";
export type FeedPresetTab = "forYou" | "needsYou" | "working" | "idle" | "all";
export type CustomSurface =
  | { kind: "chat" }
  | { kind: "home" }
  | { kind: "feed" }
  | { kind: "canvas" }
  | { kind: "space"; groupId: string }
  | { kind: "council"; councilId: string | null }
  | { kind: "swarm"; swarmId: string | null }
  | { kind: "amp"; threadId?: string | null }
  | { kind: "capy"; threadId?: string | null }
  | { kind: "hoplite"; threadId?: string | null };

export type CustomThreadLinkKind = "branch" | "related";

export interface CustomThreadLink {
  id: string;
  fromKey: string; // `${environmentId}:${threadId}`
  toKey: string; // `${environmentId}:${threadId}`
  kind: CustomThreadLinkKind;
  label?: string;
  createdAtMs: number;
}

export interface CustomEnvironmentItem {
  id: string;
  label: string;
  device: string;
  connected: boolean;
  isPrimary?: boolean;
  isDemo?: boolean;
}

export interface CustomThreadItem {
  key: string; // `${environmentId}:${threadId}`
  id: string;
  environmentId: string;
  environmentLabel: string;
  deviceLabel: string;
  projectId: string;
  projectName: string;
  title: string;
  branch: string | null;
  cwd?: string | null;
  status: CustomThreadStatus;
  isWaiting?: boolean;
  hasPendingApproval: boolean;
  pinned: boolean;
  updatedAtMs: number;
  nativeParentKey: string | null;
  providerInstanceId?: string | null;
  activeProviderThreadId?: string | null;
  modelSlug?: string | null;
  isDemo?: boolean;
}

export interface CustomGroup {
  id: string;
  name: string;
  color: string;
  /** Optional Lucide icon key for presentation-style group badges on Canvas & Sidebar. */
  icon?: string;
  collapsed?: boolean;
  /** Optional parent group id for 1-level subgroup nesting (null/undefined = top-level group). */
  parentGroupId?: string | null;
  memberThreadKeys: string[];
  /** Case-insensitive title substrings (or /regex/) that auto-route unmatched threads into this group. */
  autoMatchPatterns?: string[];
}

export interface CustomLabel {
  id: string;
  name: string;
  color: string;
}

export interface CustomSidebarFilters {
  query: string;
  environmentIds: string[]; // empty = all
  projectIds: string[]; // empty = all
  groupIds: string[]; // empty = all; may contain "ungrouped" or group ids
  labelIds: string[]; // empty = all
  statuses: CustomThreadStatus[]; // empty = all
  timeWindow: TimeWindowFilter;
  timeDirection: TimeDirection;
  customHours: string; // e.g. "3", "12", "30m", "3d"
}

export interface SavedFilterLens {
  id: string;
  name: string;
  filters: CustomSidebarFilters;
}
