export type CustomThreadStatus = "working" | "idle" | "settled" | "archived";
export type CustomSidebarMode = "groups" | "projects" | "environments" | "stock";
export type TimeWindowFilter = "all" | "1h" | "6h" | "24h" | "7d" | "custom";
export type TimeDirection = "within" | "older";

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
  status: CustomThreadStatus;
  hasPendingApproval: boolean;
  pinned: boolean;
  updatedAtMs: number;
  nativeParentKey: string | null;
  isDemo?: boolean;
}

export interface CustomGroup {
  id: string;
  name: string;
  color: string;
  collapsed?: boolean;
  memberThreadKeys: string[];
}

export interface CustomLabel {
  id: string;
  name: string;
  color: string;
}

export interface CustomSidebarFilters {
  query: string;
  environmentId: string; // "all" or id
  projectId: string; // "all" or id
  groupId: string; // "all" | "ungrouped" | groupId
  labelId: string; // "all" or labelId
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
