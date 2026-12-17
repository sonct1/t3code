/**
 * Capy API v1 client, SSE live streaming engine, device-local credential storage,
 * and T3 Code ACP cross-linking helpers for the T3 Code Custom Frontend.
 *
 * OpenAPI spec: https://docs.capy.ai/openapi.json
 * Base URL: https://api.capy.ai/api/v1 (routed via `:3774/api/capy-proxy/*` when available)
 *
 * Security note: API key is stored ONLY in device-local browser storage
 * (`t3code:capy-api:v1`, never inside synced workspace state), and optionally
 * provisioned to `~/.config/capy/api-key` (0600, loopback-only) for `capy-acp`.
 */

export const CAPY_API_BASE = "https://api.capy.ai/api/v1";
export const CAPY_WEB_BASE = "https://capy.ai";
export const CAPY_LOCAL_CONFIG_STORAGE_KEY = "t3code:capy-api:v1";

export type CapyThreadStatus = "working" | "waiting" | "idle" | "failed" | "archived";
export type CapySubagentStatus = "working" | "waiting" | "idle" | "done" | "failed";
export type CapyMachineSize = "small" | "medium" | "large" | "ultra" | "hyper" | "bigguy";
export type CapyDeliveryMode = "interrupt" | "steer" | "queue";
export type CapyReasoningMode =
  | "none"
  | "instant"
  | "minimal"
  | "low"
  | "medium"
  | "high"
  | "xhigh"
  | "max"
  | "persistent";

export interface CapyLocalConfig {
  apiKey: string;
  liveStream: boolean;
}

export const DEFAULT_CAPY_LOCAL_CONFIG: CapyLocalConfig = {
  apiKey: "",
  liveStream: true,
};

export interface CapyModelItem {
  id?: string | undefined;
  modelId?: string | undefined;
  name?: string | undefined;
  displayName?: string | undefined;
  label?: string | undefined;
  billing?: string | undefined;
  route?: "member_seat" | "member_credential" | "org_credential" | "capy" | string | undefined;
  provider?: string | undefined;
  reasoningModes?: string[] | undefined;
  modes?: string[] | undefined;
  [key: string]: unknown;
}

export interface CapyUser {
  id: string;
  name?: string | undefined;
  email?: string | undefined;
  avatar?: string | undefined;
  [key: string]: unknown;
}

export interface CapyThreadAttachment {
  id: string;
  name?: string | undefined;
  mediaType?: string | undefined;
  sizeBytes?: number | undefined;
  title?: string | undefined;
  messageId?: string | undefined;
  source?: string | undefined;
  createdAt?: string | undefined;
  [key: string]: unknown;
}

export interface CapyModelListResponse {
  items: CapyModelItem[];
  default?: { modelId?: string | undefined; [key: string]: unknown } | undefined;
}

export interface CapyProject {
  id: string;
  name?: string | undefined;
  slug?: string | undefined;
  repoName?: string | undefined;
  repositoryUrl?: string | undefined;
  repos?: Array<{ repoFullName?: string | undefined; defaultBranch?: string | undefined }> | undefined;
  defaultBranch?: string | undefined;
  [key: string]: unknown;
}

export interface CapyDock {
  id: string;
  name: string;
  poolId?: string | undefined;
  state?: "added" | "connected" | "verified" | "revoked" | string | undefined;
  online?: boolean | undefined;
  available?: boolean | undefined;
  paused?: boolean | undefined;
  verified?: boolean | undefined;
  sources?: string[] | undefined;
  previews?: boolean | undefined;
  docker?: string | undefined;
  maxSandboxes?: number | null | undefined;
  [key: string]: unknown;
}

export interface CapyDockPool {
  id: string;
  name?: string | undefined;
  [key: string]: unknown;
}

export interface CapyDockListResponse {
  docks: CapyDock[];
  pools?: CapyDockPool[] | undefined;
}

export interface CapyFolder {
  id: string;
  name?: string | null | undefined;
  kind?: "pinned" | "custom" | string | undefined;
  visibility?: "private" | "shared" | string | undefined;
  section?: "threads" | "captains" | string | undefined;
  color?: string | undefined;
  threadCount?: number | undefined;
  [key: string]: unknown;
}

export interface CapyThread {
  id: string;
  projectId?: string | null | undefined;
  authorId?: string | null | undefined;
  title?: string | null | undefined;
  titleCustom?: boolean | undefined;
  status: CapyThreadStatus | string;
  archived?: boolean | undefined;
  pinned?: boolean | undefined;
  unread?: boolean | undefined;
  hasUnreads?: boolean | undefined;
  needsYou?: boolean | undefined;
  crewNeedsYou?: boolean | undefined;
  mentionCount?: number | undefined;
  crewMentionCount?: number | undefined;
  crewCount?: number | undefined;
  member?: boolean | undefined;
  subscribed?: boolean | undefined;
  visibility?: string | undefined;
  usage?: {
    llmCredits?: number | undefined;
    imageCredits?: number | undefined;
    vmCredits?: number | undefined;
    totalCredits?: number | undefined;
    [key: string]: unknown;
  } | undefined;
  captain?: { jamId?: string | undefined; name?: string | undefined; avatar?: string | undefined } | null | undefined;
  linearIssue?: { key?: string | undefined; url?: string | undefined } | null | undefined;
  ask?: {
    key?: string | undefined;
    kind?: string | undefined;
    requestKind?: string | undefined;
    text?: string | undefined;
    [key: string]: unknown;
  } | null | undefined;
  lastModelId?: string | null | undefined;
  captainId?: string | null | undefined;
  dock?: string | null | undefined;
  dockId?: string | null | undefined;
  machineSize?: string | null | undefined;
  branch?: string | null | undefined;
  createdAt?: string | undefined;
  updatedAt?: string | undefined;
  lastActivityAt?: string | null | undefined;
  pullRequests?: Array<{ url?: string | undefined; number?: number | undefined; title?: string | undefined }> | undefined;
  [key: string]: unknown;
}

export interface CapyMessage {
  id: string;
  source: "user" | "assistant" | "tool" | string;
  text?: string | undefined;
  tool?: string | undefined;
  callId?: string | undefined;
  model?: string | undefined;
  authorName?: string | undefined;
  createdAt?: string | undefined;
  queued?: boolean | undefined;
  editOf?: string | undefined;
  files?: Array<{ id?: string | undefined; name?: string | undefined; url?: string | undefined; mimeType?: string | undefined }> | undefined;
  [key: string]: unknown;
}

export interface CapySubagent {
  id: string;
  threadId: string;
  parentId?: string | undefined;
  subagentPath?: string | undefined;
  taskPath?: string | undefined;
  title?: string | null | undefined;
  status: CapySubagentStatus | string;
  archived?: boolean | undefined;
  createdAt?: string | undefined;
  updatedAt?: string | undefined;
  lastActivityAt?: string | null | undefined;
  [key: string]: unknown;
}

export interface CapyCaptain {
  id: string;
  projectId?: string | null | undefined;
  title?: string | null | undefined;
  name?: string | undefined;
  brief?: string | undefined;
  status?: string | undefined;
  archived?: boolean | undefined;
  crewCount?: number | undefined;
  crewNeedsYou?: boolean | undefined;
  crewMentionCount?: number | undefined;
  createdAt?: string | undefined;
  updatedAt?: string | undefined;
  lastActivityAt?: string | null | undefined;
  [key: string]: unknown;
}

export interface CapyIssue {
  id?: string | undefined;
  code: string;
  title: string;
  description?: string | null | undefined;
  stateId?: string | undefined;
  stateName?: string | undefined;
  state?: { id?: string | undefined; name?: string | undefined; color?: string | undefined } | undefined;
  priority?: string | number | undefined;
  labels?: Array<{ id?: string | undefined; name: string; color?: string | undefined } | string> | undefined;
  projectId?: string | null | undefined;
  createdAt?: string | undefined;
  updatedAt?: string | undefined;
  [key: string]: unknown;
}

export interface CapyIssueState {
  id: string;
  name: string;
  color?: string | undefined;
  isDefault?: boolean | undefined;
  [key: string]: unknown;
}

export interface CapyIssueLabel {
  id: string;
  name: string;
  color?: string | undefined;
  [key: string]: unknown;
}

export interface CapyAutomation {
  id: string;
  name?: string | undefined;
  title?: string | undefined;
  enabled?: boolean | undefined;
  deleted?: boolean | undefined;
  triggerType?: string | undefined;
  schedule?: string | undefined;
  projectId?: string | null | undefined;
  prompt?: string | undefined;
  webhookUrl?: string | undefined;
  createdAt?: string | undefined;
  updatedAt?: string | undefined;
  [key: string]: unknown;
}

export interface CapyAutomationRun {
  id: string;
  status?: string | undefined;
  jamId?: string | null | undefined;
  threadId?: string | null | undefined;
  createdAt?: string | undefined;
  startedAt?: string | undefined;
  finishedAt?: string | undefined;
  failure?: string | null | undefined;
  error?: string | null | undefined;
  [key: string]: unknown;
}

export interface CapyReviewRule {
  id: string;
  name?: string | undefined;
  title?: string | undefined;
  description?: string | undefined;
  instructions?: string | undefined;
  enabled?: boolean | undefined;
  [key: string]: unknown;
}

export interface CapyUsageBalance {
  remainingDollars?: number | null | undefined;
  grantedDollars?: number | null | undefined;
  usedDollars?: number | null | undefined;
  unlimited?: boolean | undefined;
  balance?: number | undefined;
  credits?: number | undefined;
  remainingUsd?: number | undefined;
  currency?: string | undefined;
  [key: string]: unknown;
}

export interface CapyModelSelection {
  modelId: string;
  reasoningMode?: CapyReasoningMode | undefined;
  modes?: {
    fast?: boolean | undefined;
    pro?: boolean | undefined;
    ultrafast?: boolean | undefined;
    daybreak?: boolean | undefined;
  } | undefined;
}

export interface CapyCreateThreadInput {
  message: string;
  requestId?: string | undefined;
  projectId?: string | undefined;
  title?: string | undefined;
  model?: CapyModelSelection | undefined;
  machineSize?: CapyMachineSize | undefined;
  dock?: string | undefined;
  captainId?: string | undefined;
  environmentVariables?: Array<{ name: string; value: string }> | undefined;
}

export class CapyApiError extends Error {
  readonly status: number;
  readonly code?: string | undefined;
  readonly retryAfterSec?: number | undefined;
  readonly details?: unknown;

  constructor(
    message: string,
    status: number,
    code?: string,
    details?: unknown,
    retryAfterSec?: number,
  ) {
    super(message);
    this.name = "CapyApiError";
    this.status = status;
    this.code = code;
    this.details = details;
    this.retryAfterSec = retryAfterSec;
  }
}

export function capyThreadWebUrl(threadId: string): string {
  return `${CAPY_WEB_BASE}/threads/${encodeURIComponent(threadId)}`;
}

export function extractCapyThreadId(input: string): string | null {
  const trimmed = input.trim();
  if (!trimmed) return null;
  const urlMatch = trimmed.match(/\/threads\/([A-Za-z0-9_-]{8,})/);
  if (urlMatch?.[1]) return urlMatch[1];
  if (/^(jam_|thr_)[A-Za-z0-9_-]{6,}$/.test(trimmed)) return trimmed;
  return null;
}

export function loadCapyLocalConfig(): CapyLocalConfig {
  try {
    if (typeof window === "undefined" || !window.localStorage) {
      return { ...DEFAULT_CAPY_LOCAL_CONFIG };
    }
    const raw = window.localStorage.getItem(CAPY_LOCAL_CONFIG_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_CAPY_LOCAL_CONFIG };
    const parsed = JSON.parse(raw) as Partial<CapyLocalConfig>;
    return {
      apiKey: typeof parsed.apiKey === "string" ? parsed.apiKey : "",
      liveStream: typeof parsed.liveStream === "boolean" ? parsed.liveStream : true,
    };
  } catch {
    return { ...DEFAULT_CAPY_LOCAL_CONFIG };
  }
}

export function saveCapyLocalConfig(config: CapyLocalConfig): CapyLocalConfig {
  const normalized: CapyLocalConfig = {
    apiKey: config.apiKey.trim(),
    liveStream: config.liveStream,
  };
  try {
    if (typeof window !== "undefined" && window.localStorage) {
      window.localStorage.setItem(CAPY_LOCAL_CONFIG_STORAGE_KEY, JSON.stringify(normalized));
    }
  } catch {
    // Ignore quota errors
  }
  return normalized;
}

export function clearCapyLocalKey(): CapyLocalConfig {
  const cur = loadCapyLocalConfig();
  return saveCapyLocalConfig({ ...cur, apiKey: "" });
}

export function resolveCapyProxyPrefix(): string | null {
  if (typeof window === "undefined") return null;
  if (window.location.port === "3774") {
    return "/api/capy-proxy";
  }
  const proto = window.location.protocol;
  const host = window.location.hostname;
  if (
    "desktopBridge" in window ||
    proto === "file:" ||
    proto === "app:" ||
    proto === "t3code:" ||
    proto === "t3code-dev:" ||
    host === "127.0.0.1" ||
    host === "localhost"
  ) {
    return "http://127.0.0.1:3774/api/capy-proxy";
  }
  return null;
}

function resolveLocalAcpKeyEndpoint(): string | null {
  if (typeof window === "undefined") return null;
  // Same-origin on `:3774` (works on BOTH localhost:3774 AND Tailscale Serve https://*.ts.net:3774!)
  if (window.location.port === "3774") {
    return "/api/capy-acp-key";
  }
  const proto = window.location.protocol;
  const host = window.location.hostname;
  if (
    "desktopBridge" in window ||
    proto === "file:" ||
    proto === "app:" ||
    proto === "t3:" ||
    proto === "t3code:" ||
    proto === "t3code-dev:" ||
    host === "127.0.0.1" ||
    host === "localhost"
  ) {
    return "http://127.0.0.1:3774/api/capy-acp-key";
  }
  return null;
}

/**
 * Provisions or removes `~/.config/capy/api-key` (0600, loopback-only via `:3774`)
 * so the native `capy-acp` provider uses the same API key automatically.
 */
export async function syncCapyKeyToLocalAcp(apiKey: string | null): Promise<boolean> {
  const endpoint = resolveLocalAcpKeyEndpoint();
  if (!endpoint) return false;
  try {
    const init: RequestInit = apiKey
      ? {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ apiKey: apiKey.trim() }),
        }
      : { method: "DELETE" };
    const res = await fetch(endpoint, init);
    return res.ok;
  } catch {
    return false;
  }
}

export async function checkLocalCapyAcpKeyStatus(): Promise<boolean> {
  const endpoint = resolveLocalAcpKeyEndpoint();
  if (!endpoint) return false;
  try {
    const res = await fetch(endpoint, { method: "GET" });
    if (!res.ok) return false;
    const data = (await res.json()) as { configured?: boolean };
    return Boolean(data.configured);
  } catch {
    return false;
  }
}

/**
 * Reads the local loopback-only ACP sessionId -> Capy jam_... threadId map from `:3774`
 * so Fleet Canvas / T3 ACP sessions cross-link 1:1 with Capy threads.
 */
export async function fetchLocalCapyAcpSessions(): Promise<Record<string, string>> {
  const endpoint = resolveLocalAcpKeyEndpoint();
  if (!endpoint) return {};
  try {
    const res = await fetch(endpoint.replace(/\/api\/capy-acp-key$/, "/api/capy-acp-sessions"), {
      method: "GET",
    });
    if (!res.ok) return {};
    const data = (await res.json()) as { sessions?: Record<string, string> };
    return data.sessions && typeof data.sessions === "object" ? data.sessions : {};
  } catch {
    return {};
  }
}

async function capyFetch(
  apiKey: string,
  path: string,
  init: RequestInit = {},
): Promise<Response> {
  const token = apiKey.trim();
  if (!token) {
    throw new CapyApiError("Capy API key is not configured.", 401, "missing_key");
  }
  const cleanPath = path.startsWith("/") ? path : `/${path}`;
  const method = (init.method || "GET").toUpperCase();
  const headers = new Headers(init.headers);
  headers.set("Authorization", `Bearer ${token}`);
  if (init.body !== undefined && !(init.body instanceof FormData) && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  const proxyPrefix = resolveCapyProxyPrefix();
  if (proxyPrefix) {
    try {
      return await fetch(`${proxyPrefix}${cleanPath}`, { ...init, headers });
    } catch (err) {
      // Only fall back to direct api.capy.ai on idempotent reads; never double-submit mutations
      if (method !== "GET" && method !== "HEAD") {
        const msg = err instanceof Error ? err.message : String(err);
        throw new CapyApiError(`Local Capy proxy error: ${msg}`, 0, "network_error");
      }
    }
  }
  try {
    return await fetch(`${CAPY_API_BASE}${cleanPath}`, { ...init, headers });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    throw new CapyApiError(`Network error reaching api.capy.ai: ${msg}`, 0, "network_error");
  }
}

async function capyFetchJson<T>(
  apiKey: string,
  path: string,
  init: RequestInit = {},
): Promise<T> {
  const res = await capyFetch(apiKey, path, init);
  const text = await res.text();
  let parsed: unknown = null;
  if (text) {
    try {
      parsed = JSON.parse(text);
    } catch {
      parsed = text;
    }
  }

  if (!res.ok) {
    let errMsg = `Capy API error (${res.status})`;
    let errCode: string | undefined;
    const retryHeader = res.headers.get("retry-after");
    const retryParsed = retryHeader ? Number(retryHeader) : NaN;
    const retryAfterSec = Number.isFinite(retryParsed) && retryParsed > 0 ? retryParsed : undefined;

    if (parsed && typeof parsed === "object") {
      const obj = parsed as Record<string, unknown>;
      const nested =
        obj.error && typeof obj.error === "object"
          ? (obj.error as Record<string, unknown>)
          : obj;
      if (typeof nested.message === "string" && nested.message.trim()) {
        errMsg = nested.message.trim();
      } else if (typeof obj.message === "string" && obj.message.trim()) {
        errMsg = obj.message.trim();
      } else if (typeof obj._tag === "string" && obj._tag.trim()) {
        errMsg = obj._tag.trim();
      }
      if (typeof obj._tag === "string" && obj._tag.trim()) {
        errCode = obj._tag.trim();
      } else if (typeof nested.code === "string") {
        errCode = nested.code;
      }
    } else if (typeof parsed === "string" && parsed.trim()) {
      errMsg = parsed.trim().slice(0, 240);
    }
    throw new CapyApiError(errMsg, res.status, errCode, parsed, retryAfterSec);
  }
  return parsed as T;
}

function extractArray<T>(data: unknown, ...keys: string[]): T[] {
  if (Array.isArray(data)) return data as T[];
  if (data && typeof data === "object") {
    const rec = data as Record<string, unknown>;
    for (const k of keys) {
      if (Array.isArray(rec[k])) return rec[k] as T[];
    }
  }
  return [];
}

// ---------------------------------------------------------------------------
// Catalog, Usage & Metadata
// ---------------------------------------------------------------------------

export async function listCapyModels(
  apiKey: string,
  signal?: AbortSignal,
): Promise<CapyModelListResponse> {
  return capyFetchJson<CapyModelListResponse>(apiKey, "/models", {
    method: "GET",
    signal: signal ?? null,
  });
}

export async function listCapyProjects(
  apiKey: string,
  signal?: AbortSignal,
): Promise<CapyProject[]> {
  const data = await capyFetchJson<unknown>(apiKey, "/projects", {
    method: "GET",
    signal: signal ?? null,
  });
  return extractArray<CapyProject>(data, "items", "projects");
}

export async function listCapyDocks(
  apiKey: string,
  signal?: AbortSignal,
): Promise<CapyDockListResponse> {
  return capyFetchJson<CapyDockListResponse>(apiKey, "/docks", {
    method: "GET",
    signal: signal ?? null,
  });
}

export async function listCapyFolders(
  apiKey: string,
  signal?: AbortSignal,
): Promise<CapyFolder[]> {
  const data = await capyFetchJson<unknown>(apiKey, "/folders", {
    method: "GET",
    signal: signal ?? null,
  });
  return extractArray<CapyFolder>(data, "items", "folders");
}

export async function getCapyUsageBalance(
  apiKey: string,
  signal?: AbortSignal,
): Promise<CapyUsageBalance> {
  return capyFetchJson<CapyUsageBalance>(apiKey, "/usage/balance", {
    method: "GET",
    signal: signal ?? null,
  });
}

export async function getCapyUsageReport(
  apiKey: string,
  opts?: { from?: string | undefined; to?: string | undefined; signal?: AbortSignal | undefined },
): Promise<Record<string, unknown>> {
  const params = new URLSearchParams();
  if (opts?.from) params.set("from", opts.from);
  if (opts?.to) params.set("to", opts.to);
  const qs = params.toString();
  return capyFetchJson<Record<string, unknown>>(apiKey, `/usage${qs ? `?${qs}` : ""}`, {
    method: "GET",
    signal: opts?.signal ?? null,
  });
}

export async function getCapyUsageSeries(
  apiKey: string,
  opts?: {
    from?: string | undefined;
    to?: string | undefined;
    granularity?: "day" | "hour" | undefined;
    groupBy?: "user" | "thread" | "item" | undefined;
    limit?: number | undefined;
    signal?: AbortSignal | undefined;
  },
): Promise<{
  currency?: string | undefined;
  items: Array<{
    start?: string | undefined;
    end?: string | undefined;
    dimensions?: Record<string, string | undefined> | undefined;
    llmDollars?: number | undefined;
    imageDollars?: number | undefined;
    vmDollars?: number | undefined;
    billedDollars?: number | undefined;
    [key: string]: unknown;
  }>;
}> {
  const params = new URLSearchParams();
  if (opts?.from) params.set("from", opts.from);
  if (opts?.to) params.set("to", opts.to);
  if (opts?.granularity) params.set("granularity", opts.granularity);
  if (opts?.groupBy) params.set("groupBy", opts.groupBy);
  if (opts?.limit) params.set("limit", String(opts.limit));
  const qs = params.toString();
  const data = await capyFetchJson<Record<string, unknown>>(
    apiKey,
    `/usage/series${qs ? `?${qs}` : ""}`,
    { method: "GET", signal: opts?.signal ?? null },
  );
  return {
    currency: typeof data.currency === "string" ? data.currency : undefined,
    items: extractArray(data, "items"),
  };
}

export async function listCapyUsers(apiKey: string, signal?: AbortSignal): Promise<CapyUser[]> {
  const data = await capyFetchJson<unknown>(apiKey, "/users", {
    method: "GET",
    signal: signal ?? null,
  });
  return extractArray<CapyUser>(data, "items", "users");
}

// ---------------------------------------------------------------------------
// Threads, Messages, Subagents & Live SSE Streaming
// ---------------------------------------------------------------------------

export async function listCapyThreads(
  apiKey: string,
  opts?: {
    projectId?: string | undefined;
    limit?: number | undefined;
    cursor?: string | undefined;
    signal?: AbortSignal | undefined;
  },
): Promise<{ items: CapyThread[]; nextCursor?: string | undefined }> {
  const params = new URLSearchParams();
  if (opts?.projectId) params.set("projectId", opts.projectId);
  if (opts?.limit) params.set("limit", String(opts.limit));
  if (opts?.cursor) params.set("cursor", opts.cursor);
  const qs = params.toString();
  const data = await capyFetchJson<Record<string, unknown>>(
    apiKey,
    `/threads${qs ? `?${qs}` : ""}`,
    { method: "GET", signal: opts?.signal ?? null },
  );
  const items = extractArray<CapyThread>(data, "items", "threads");
  const nextCursor =
    typeof data.nextCursor === "string"
      ? data.nextCursor
      : typeof data.cursor === "string"
        ? data.cursor
        : undefined;
  return { items, nextCursor };
}

export async function getCapyThread(
  apiKey: string,
  threadId: string,
  signal?: AbortSignal,
): Promise<CapyThread> {
  return capyFetchJson<CapyThread>(apiKey, `/threads/${encodeURIComponent(threadId)}`, {
    method: "GET",
    signal: signal ?? null,
  });
}

export async function createCapyThread(
  apiKey: string,
  input: CapyCreateThreadInput,
): Promise<CapyThread> {
  const payload: Record<string, unknown> = {
    requestId: input.requestId ?? `t3-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`,
    message: input.message,
  };
  if (input.projectId) payload.projectId = input.projectId;
  if (input.title?.trim()) payload.title = input.title.trim();
  if (input.model) payload.model = input.model;
  if (input.dock) {
    payload.dock = input.dock;
  } else if (input.machineSize) {
    payload.machineSize = input.machineSize;
  }
  if (input.captainId) payload.captainId = input.captainId;
  if (input.environmentVariables && input.environmentVariables.length > 0) {
    payload.environmentVariables = input.environmentVariables;
  }

  return capyFetchJson<CapyThread>(apiKey, "/threads", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function renameCapyThread(
  apiKey: string,
  threadId: string,
  title: string,
): Promise<CapyThread> {
  return capyFetchJson<CapyThread>(apiKey, `/threads/${encodeURIComponent(threadId)}`, {
    method: "PATCH",
    body: JSON.stringify({ title }),
  });
}

export async function regenerateCapyThreadTitle(
  apiKey: string,
  threadId: string,
): Promise<unknown> {
  return capyFetchJson(apiKey, `/threads/${encodeURIComponent(threadId)}/regenerate-title`, {
    method: "POST",
    body: JSON.stringify({}),
  });
}

export async function archiveCapyThread(apiKey: string, threadId: string): Promise<unknown> {
  return capyFetchJson(apiKey, `/threads/${encodeURIComponent(threadId)}/archive`, {
    method: "POST",
    body: JSON.stringify({}),
  });
}

export async function unarchiveCapyThread(apiKey: string, threadId: string): Promise<unknown> {
  return capyFetchJson(apiKey, `/threads/${encodeURIComponent(threadId)}/unarchive`, {
    method: "POST",
    body: JSON.stringify({}),
  });
}

export async function pinCapyThreads(apiKey: string, threadIds: string[]): Promise<unknown> {
  return capyFetchJson(apiKey, "/threads/pin", {
    method: "POST",
    body: JSON.stringify({ threadIds }),
  });
}

export async function unpinCapyThreads(apiKey: string, threadIds: string[]): Promise<unknown> {
  return capyFetchJson(apiKey, "/threads/unpin", {
    method: "POST",
    body: JSON.stringify({ threadIds }),
  });
}

export async function markCapyThreadRead(
  apiKey: string,
  threadId: string,
  eventId: string,
): Promise<unknown> {
  return capyFetchJson(apiKey, `/threads/${encodeURIComponent(threadId)}/read`, {
    method: "PUT",
    body: JSON.stringify({ eventId }),
  });
}

export async function markCapyThreadUnread(apiKey: string, threadId: string): Promise<unknown> {
  return capyFetchJson(apiKey, `/threads/${encodeURIComponent(threadId)}/unread`, {
    method: "PUT",
    body: JSON.stringify({}),
  });
}

export async function joinCapyThread(apiKey: string, threadId: string): Promise<CapyThread> {
  return capyFetchJson<CapyThread>(apiKey, `/threads/${encodeURIComponent(threadId)}/join`, {
    method: "POST",
    body: JSON.stringify({}),
  });
}

export async function leaveCapyThread(apiKey: string, threadId: string): Promise<unknown> {
  return capyFetchJson(apiKey, `/threads/${encodeURIComponent(threadId)}/leave`, {
    method: "POST",
    body: JSON.stringify({}),
  });
}

export async function subscribeCapyThread(apiKey: string, threadId: string): Promise<CapyThread> {
  return capyFetchJson<CapyThread>(apiKey, `/threads/${encodeURIComponent(threadId)}/subscribe`, {
    method: "POST",
    body: JSON.stringify({}),
  });
}

export async function unsubscribeCapyThread(apiKey: string, threadId: string): Promise<CapyThread> {
  return capyFetchJson<CapyThread>(apiKey, `/threads/${encodeURIComponent(threadId)}/unsubscribe`, {
    method: "POST",
    body: JSON.stringify({}),
  });
}

export async function attachCapyThreadProject(
  apiKey: string,
  threadId: string,
  projectId: string,
): Promise<CapyThread> {
  return capyFetchJson<CapyThread>(apiKey, `/threads/${encodeURIComponent(threadId)}/project`, {
    method: "PUT",
    body: JSON.stringify({ projectId }),
  });
}

export async function detachCapyThreadProject(apiKey: string, threadId: string): Promise<CapyThread> {
  return capyFetchJson<CapyThread>(apiKey, `/threads/${encodeURIComponent(threadId)}/project`, {
    method: "DELETE",
  });
}

export async function listCapyThreadAttachments(
  apiKey: string,
  threadId: string,
  signal?: AbortSignal,
): Promise<CapyThreadAttachment[]> {
  const data = await capyFetchJson<unknown>(
    apiKey,
    `/threads/${encodeURIComponent(threadId)}/attachments?limit=100`,
    { method: "GET", signal: signal ?? null },
  );
  return extractArray<CapyThreadAttachment>(data, "items", "attachments");
}

export async function getCapyThreadAttachmentDownloadUrl(
  apiKey: string,
  threadId: string,
  fileId: string,
): Promise<{ url: string; expiresAt?: string | undefined }> {
  return capyFetchJson(
    apiKey,
    `/threads/${encodeURIComponent(threadId)}/attachments/${encodeURIComponent(fileId)}/download`,
    { method: "GET" },
  );
}

export async function listCapyMessageVersions(
  apiKey: string,
  threadId: string,
  eventId: string,
): Promise<CapyMessage[]> {
  const data = await capyFetchJson<unknown>(
    apiKey,
    `/threads/${encodeURIComponent(threadId)}/messages/${encodeURIComponent(eventId)}/versions`,
    { method: "GET" },
  );
  return extractArray<CapyMessage>(data, "items", "versions");
}

export async function removeCapyThreadsFromFolder(
  apiKey: string,
  folderId: string,
  threadIds: string[],
): Promise<unknown> {
  return capyFetchJson(apiKey, `/folders/${encodeURIComponent(folderId)}/threads`, {
    method: "DELETE",
    body: JSON.stringify({ threadIds }),
  });
}

export async function listCapyFolderThreads(
  apiKey: string,
  folderId: string,
  signal?: AbortSignal,
): Promise<CapyThread[]> {
  const data = await capyFetchJson<unknown>(
    apiKey,
    `/folders/${encodeURIComponent(folderId)}/threads`,
    { method: "GET", signal: signal ?? null },
  );
  return extractArray<CapyThread>(data, "items", "threads");
}

export async function takeOverCapyThread(apiKey: string, threadId: string): Promise<unknown> {
  return capyFetchJson(apiKey, `/threads/${encodeURIComponent(threadId)}/takeover`, {
    method: "POST",
    body: JSON.stringify({}),
  });
}

export async function fileCapyThreadsInFolder(
  apiKey: string,
  folderId: string,
  threadIds: string[],
): Promise<unknown> {
  return capyFetchJson(apiKey, `/folders/${encodeURIComponent(folderId)}/threads`, {
    method: "POST",
    body: JSON.stringify({ threadIds }),
  });
}

export async function listCapyThreadMessages(
  apiKey: string,
  threadId: string,
  opts?: {
    limit?: number | undefined;
    after?: string | undefined;
    before?: string | undefined;
    signal?: AbortSignal | undefined;
  },
): Promise<{
  items: CapyMessage[];
  cursor?: string | undefined;
  beforeCursor?: string | undefined;
}> {
  const params = new URLSearchParams();
  if (opts?.limit) params.set("limit", String(opts.limit));
  if (opts?.after) params.set("after", opts.after);
  if (opts?.before) params.set("before", opts.before);
  const qs = params.toString();
  const data = await capyFetchJson<Record<string, unknown>>(
    apiKey,
    `/threads/${encodeURIComponent(threadId)}/messages${qs ? `?${qs}` : ""}`,
    { method: "GET", signal: opts?.signal ?? null },
  );
  const items = extractArray<CapyMessage>(data, "items", "messages");
  const cursor = typeof data.cursor === "string" && data.cursor ? data.cursor : undefined;
  const beforeCursor =
    typeof data.beforeCursor === "string" && data.beforeCursor ? data.beforeCursor : undefined;
  return { items, cursor, beforeCursor };
}

/**
 * Walks forward through `GET /threads/{id}/messages` using `after=cursor`
 * (guarding against unchanged cursors) so transcripts >200 events load up to the latest message.
 */
export async function fetchAllCapyThreadMessages(
  apiKey: string,
  threadId: string,
  opts?: {
    after?: string | undefined;
    maxPages?: number | undefined;
    signal?: AbortSignal | undefined;
    onPage?: ((items: CapyMessage[], cursor: string | undefined) => void) | undefined;
  },
): Promise<{ items: CapyMessage[]; cursor?: string | undefined }> {
  const maxPages = opts?.maxPages ?? 25;
  let all: CapyMessage[] = [];
  let cursor: string | undefined = opts?.after;

  for (let page = 0; page < maxPages; page++) {
    const res = await listCapyThreadMessages(apiKey, threadId, {
      limit: 200,
      after: cursor,
      signal: opts?.signal,
    });
    if (res.items.length > 0) {
      all = mergeCapyMessages(all, res.items);
      opts?.onPage?.(all, res.cursor ?? cursor);
    }
    const next = res.cursor;
    if (!next || next === cursor || res.items.length < 200) {
      cursor = next ?? cursor;
      break;
    }
    cursor = next;
  }
  return { items: all, cursor };
}

export async function sendCapyMessage(
  apiKey: string,
  threadId: string,
  input: {
    text: string;
    delivery?: CapyDeliveryMode | undefined;
    model?: CapyModelSelection | undefined;
    files?: Array<{ fileId: string; name?: string | undefined }> | undefined;
    editOf?: string | undefined;
    clientKey?: string | undefined;
  },
): Promise<unknown> {
  const payload: Record<string, unknown> = {
    text: input.text,
    delivery: input.delivery ?? "steer",
    clientKey: input.clientKey ?? `t3-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`,
  };
  if (input.model) payload.model = input.model;
  if (input.files && input.files.length > 0) payload.files = input.files;
  if (input.editOf) payload.editOf = input.editOf;

  return capyFetchJson(apiKey, `/threads/${encodeURIComponent(threadId)}/message`, {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function interruptCapyThread(apiKey: string, threadId: string): Promise<unknown> {
  return capyFetchJson(apiKey, `/threads/${encodeURIComponent(threadId)}/interrupt`, {
    method: "POST",
    body: JSON.stringify({}),
  });
}

export async function cancelQueuedCapyMessage(
  apiKey: string,
  threadId: string,
  eventId: string,
): Promise<unknown> {
  return capyFetchJson(
    apiKey,
    `/threads/${encodeURIComponent(threadId)}/messages/${encodeURIComponent(eventId)}/cancel`,
    { method: "POST", body: JSON.stringify({}) },
  );
}

export async function sendQueuedCapyMessageNow(
  apiKey: string,
  threadId: string,
  eventId: string,
): Promise<unknown> {
  return capyFetchJson(
    apiKey,
    `/threads/${encodeURIComponent(threadId)}/messages/${encodeURIComponent(eventId)}/send-now`,
    { method: "POST", body: JSON.stringify({}) },
  );
}

/**
 * Official Capy 3-step file upload:
 * 1. `POST /files` with JSON `{ files: [{ name, mediaType, sizeBytes }] }` -> `targets[]`
 * 2. `PUT` each file's bytes to `targets[i].url` with its declared `Content-Type`
 * 3. Attach `{ fileId, name }` on `SendMessageRequest.files`
 */
export async function uploadCapyFiles(
  apiKey: string,
  files: File[],
  signal?: AbortSignal,
): Promise<Array<{ fileId: string; name: string }>> {
  if (files.length === 0) return [];
  const descriptors = files.map((f) => ({
    name: f.name,
    mediaType: f.type || "application/octet-stream",
    sizeBytes: f.size,
  }));
  const data = await capyFetchJson<{
    targets?: Array<{ fileId?: string; url?: string; expiresAt?: string }>;
  }>(apiKey, "/files", {
    method: "POST",
    body: JSON.stringify({ files: descriptors }),
    signal: signal ?? null,
  });
  const targets = Array.isArray(data.targets) ? data.targets : [];
  if (targets.length !== files.length) {
    throw new CapyApiError("Capy /files returned unexpected upload targets.", 502);
  }
  const uploaded: Array<{ fileId: string; name: string }> = [];
  for (let i = 0; i < files.length; i++) {
    const file = files[i]!;
    const desc = descriptors[i]!;
    const target = targets[i];
    if (!target?.url || !target?.fileId) {
      throw new CapyApiError(`Missing upload target for ${file.name}.`, 502);
    }
    const putRes = await fetch(target.url, {
      method: "PUT",
      headers: { "Content-Type": desc.mediaType },
      body: file,
      signal: signal ?? null,
    });
    if (!putRes.ok) {
      throw new CapyApiError(`Failed uploading ${file.name} (${putRes.status}).`, putRes.status);
    }
    uploaded.push({ fileId: target.fileId, name: file.name });
  }
  return uploaded;
}

export async function listCapySubagents(
  apiKey: string,
  threadId: string,
  signal?: AbortSignal,
): Promise<CapySubagent[]> {
  const data = await capyFetchJson<unknown>(
    apiKey,
    `/threads/${encodeURIComponent(threadId)}/subagents`,
    { method: "GET", signal: signal ?? null },
  );
  return extractArray<CapySubagent>(data, "items", "subagents");
}

export async function listCapySubagentMessages(
  apiKey: string,
  subagentId: string,
  signal?: AbortSignal,
): Promise<CapyMessage[]> {
  const data = await capyFetchJson<unknown>(
    apiKey,
    `/subagents/${encodeURIComponent(subagentId)}/messages`,
    { method: "GET", signal: signal ?? null },
  );
  return extractArray<CapyMessage>(data, "items", "messages");
}

export interface CapySseEvent {
  event: string;
  id?: string | undefined;
  data: unknown;
}

/**
 * Parses a single SSE stream (`GET /threads/{id}/stream` or `/subagents/{id}/stream`)
 * using Fetch + ReadableStream (supporting Authorization & Last-Event-ID headers).
 */
export async function streamCapySse(
  apiKey: string,
  path: string,
  opts: {
    after?: string | undefined;
    signal?: AbortSignal | undefined;
    onOpen?: (() => void) | undefined;
    onRetry?: ((retryMs: number) => void) | undefined;
    onEvent: (evt: CapySseEvent) => void;
  },
): Promise<{ sawDone: boolean }> {
  const sep = path.includes("?") ? "&" : "?";
  const fullPath = opts.after
    ? `${path}${sep}after=${encodeURIComponent(opts.after)}`
    : path;

  const headers: Record<string, string> = { Accept: "text/event-stream" };
  if (opts.after) headers["Last-Event-ID"] = opts.after;

  const res = await capyFetch(apiKey, fullPath, {
    method: "GET",
    headers,
    signal: opts.signal ?? null,
  });

  if (!res.ok || !res.body) {
    const txt = await res.text().catch(() => "");
    const retryHeader = res.headers.get("retry-after");
    const retryParsed = retryHeader ? Number(retryHeader) : NaN;
    const retryAfterSec = Number.isFinite(retryParsed) && retryParsed > 0 ? retryParsed : undefined;
    throw new CapyApiError(
      txt.trim().slice(0, 220) || `Capy SSE stream error (${res.status})`,
      res.status,
      undefined,
      undefined,
      retryAfterSec,
    );
  }

  opts.onOpen?.();

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let eventName = "message";
  let eventId: string | undefined;
  let dataLines: string[] = [];
  let sawDone = false;

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      let nlIdx: number;
      while ((nlIdx = buffer.indexOf("\n")) !== -1) {
        let line = buffer.slice(0, nlIdx);
        buffer = buffer.slice(nlIdx + 1);
        if (line.endsWith("\r")) line = line.slice(0, -1);

        if (line === "") {
          if (dataLines.length > 0) {
            const raw = dataLines.join("\n");
            let parsed: unknown = raw;
            try {
              parsed = JSON.parse(raw);
            } catch {
              // Keep raw string
            }
            if (eventName === "done") sawDone = true;
            opts.onEvent({ event: eventName, id: eventId, data: parsed });
          }
          eventName = "message";
          eventId = undefined;
          dataLines = [];
          continue;
        }
        if (line.startsWith(":")) continue;
        if (line.startsWith("event:")) {
          eventName = line.slice(6).trim();
        } else if (line.startsWith("id:")) {
          eventId = line.slice(3).trim();
        } else if (line.startsWith("retry:")) {
          const retryMs = Number(line.slice(6).trim());
          if (Number.isFinite(retryMs) && retryMs > 0) opts.onRetry?.(retryMs);
        } else if (line.startsWith("data:")) {
          dataLines.push(line.slice(5).trimStart());
        }
      }
    }
  } finally {
    try {
      await reader.cancel();
    } catch {
      // Ignore cancel errors
    }
  }
  return { sawDone };
}

// ---------------------------------------------------------------------------
// Captains & Crews
// ---------------------------------------------------------------------------

export async function listCapyCaptains(
  apiKey: string,
  signal?: AbortSignal,
): Promise<CapyCaptain[]> {
  const data = await capyFetchJson<unknown>(apiKey, "/captains", {
    method: "GET",
    signal: signal ?? null,
  });
  return extractArray<CapyCaptain>(data, "items", "captains");
}

export async function createCapyCaptain(
  apiKey: string,
  input: {
    name: string;
    brief?: string | undefined;
    projectId?: string | undefined;
    model?: CapyModelSelection | undefined;
  },
): Promise<CapyCaptain> {
  const payload: Record<string, unknown> = {
    requestId: `t3-cap-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`,
    name: input.name.trim(),
  };
  if (input.brief?.trim()) payload.brief = input.brief.trim();
  if (input.projectId) payload.projectId = input.projectId;
  if (input.model) payload.model = input.model;
  return capyFetchJson<CapyCaptain>(apiKey, "/captains", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function listCapyCaptainCrew(
  apiKey: string,
  captainId: string,
  signal?: AbortSignal,
): Promise<CapyThread[]> {
  const data = await capyFetchJson<unknown>(
    apiKey,
    `/captains/${encodeURIComponent(captainId)}/crew`,
    { method: "GET", signal: signal ?? null },
  );
  return extractArray<CapyThread>(data, "items", "crew", "threads");
}

export async function addCapyCaptainCrew(
  apiKey: string,
  captainId: string,
  threadId: string,
  confirmAccess = true,
): Promise<unknown> {
  return capyFetchJson(apiKey, `/captains/${encodeURIComponent(captainId)}/crew`, {
    method: "POST",
    body: JSON.stringify({ threadId, confirmAccess }),
  });
}

export async function removeCapyCaptainCrew(
  apiKey: string,
  captainId: string,
  threadId: string,
): Promise<unknown> {
  return capyFetchJson(
    apiKey,
    `/captains/${encodeURIComponent(captainId)}/crew/${encodeURIComponent(threadId)}`,
    { method: "DELETE" },
  );
}

export async function getCapyCaptainDigest(
  apiKey: string,
  captainId: string,
  signal?: AbortSignal,
): Promise<Record<string, unknown>> {
  return capyFetchJson<Record<string, unknown>>(
    apiKey,
    `/captains/${encodeURIComponent(captainId)}/digest`,
    { method: "GET", signal: signal ?? null },
  );
}

// ---------------------------------------------------------------------------
// Project Env Vars
// ---------------------------------------------------------------------------

export interface CapyProjectEnvVar {
  name: string;
  description?: string | null | undefined;
  updatedAt?: string | undefined;
  [key: string]: unknown;
}

export async function listCapyProjectEnvVars(
  apiKey: string,
  projectId: string,
  signal?: AbortSignal,
): Promise<CapyProjectEnvVar[]> {
  const data = await capyFetchJson<unknown>(
    apiKey,
    `/projects/${encodeURIComponent(projectId)}/environment-variables`,
    { method: "GET", signal: signal ?? null },
  );
  return extractArray<CapyProjectEnvVar>(data, "entries", "items", "environmentVariables");
}

export async function setCapyProjectEnvVars(
  apiKey: string,
  projectId: string,
  entries: Array<{ name: string; value: string; description?: string | undefined }>,
): Promise<unknown> {
  return capyFetchJson(
    apiKey,
    `/projects/${encodeURIComponent(projectId)}/environment-variables`,
    { method: "PUT", body: JSON.stringify({ entries }) },
  );
}

export async function deleteCapyProjectEnvVars(
  apiKey: string,
  projectId: string,
  names: string[],
): Promise<unknown> {
  return capyFetchJson(
    apiKey,
    `/projects/${encodeURIComponent(projectId)}/environment-variables`,
    { method: "DELETE", body: JSON.stringify({ names }) },
  );
}

// ---------------------------------------------------------------------------
// Issues
// ---------------------------------------------------------------------------

export async function listCapyIssues(
  apiKey: string,
  signal?: AbortSignal,
): Promise<CapyIssue[]> {
  const data = await capyFetchJson<unknown>(apiKey, "/issues", {
    method: "GET",
    signal: signal ?? null,
  });
  return extractArray<CapyIssue>(data, "items", "issues");
}

export async function listCapyIssueStates(
  apiKey: string,
  signal?: AbortSignal,
): Promise<CapyIssueState[]> {
  const data = await capyFetchJson<unknown>(apiKey, "/issue-states", {
    method: "GET",
    signal: signal ?? null,
  });
  return extractArray<CapyIssueState>(data, "items", "states");
}

export async function listCapyIssueLabels(
  apiKey: string,
  signal?: AbortSignal,
): Promise<CapyIssueLabel[]> {
  const data = await capyFetchJson<unknown>(apiKey, "/issue-labels", {
    method: "GET",
    signal: signal ?? null,
  });
  return extractArray<CapyIssueLabel>(data, "items", "labels");
}

export async function createCapyIssue(
  apiKey: string,
  input: {
    projectId: string;
    title: string;
    description?: string | undefined;
    stateId?: string | undefined;
  },
): Promise<CapyIssue> {
  const payload: Record<string, unknown> = {
    projectId: input.projectId,
    title: input.title,
  };
  if (input.description?.trim()) payload.description = input.description.trim();
  if (input.stateId) payload.stateId = input.stateId;
  return capyFetchJson<CapyIssue>(apiKey, "/issues", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function getCapyIssue(
  apiKey: string,
  code: string,
  signal?: AbortSignal,
): Promise<CapyIssue> {
  return capyFetchJson<CapyIssue>(apiKey, `/issues/${encodeURIComponent(code)}`, {
    method: "GET",
    signal: signal ?? null,
  });
}

export async function updateCapyIssue(
  apiKey: string,
  code: string,
  patch: {
    title?: string | undefined;
    description?: string | undefined;
    stateId?: string | undefined;
    priority?: string | number | undefined;
    assignees?: string[] | undefined;
    labelIds?: string[] | undefined;
  },
): Promise<CapyIssue> {
  return capyFetchJson<CapyIssue>(apiKey, `/issues/${encodeURIComponent(code)}`, {
    method: "PATCH",
    body: JSON.stringify(patch),
  });
}

export async function createCapyIssueLabel(
  apiKey: string,
  input: { name: string; color: string },
): Promise<CapyIssueLabel> {
  return capyFetchJson<CapyIssueLabel>(apiKey, "/issue-labels", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export async function listCapyIssueTimeline(
  apiKey: string,
  code: string,
  signal?: AbortSignal,
): Promise<Array<Record<string, unknown>>> {
  const data = await capyFetchJson<unknown>(
    apiKey,
    `/issues/${encodeURIComponent(code)}/timeline`,
    { method: "GET", signal: signal ?? null },
  );
  return extractArray(data, "items", "events", "timeline");
}

export async function listCapyIssueRelations(
  apiKey: string,
  code: string,
  signal?: AbortSignal,
): Promise<Array<Record<string, unknown>>> {
  const data = await capyFetchJson<unknown>(
    apiKey,
    `/issues/${encodeURIComponent(code)}/relations`,
    { method: "GET", signal: signal ?? null },
  );
  return extractArray(data, "items", "relations");
}

export async function addCapyIssueRelation(
  apiKey: string,
  code: string,
  relation: string,
  issue: string,
): Promise<unknown> {
  return capyFetchJson(apiKey, `/issues/${encodeURIComponent(code)}/relations`, {
    method: "POST",
    body: JSON.stringify({ relation, issue }),
  });
}

export async function removeCapyIssueRelation(
  apiKey: string,
  code: string,
  issue: string,
): Promise<unknown> {
  return capyFetchJson(apiKey, `/issues/${encodeURIComponent(code)}/relations`, {
    method: "DELETE",
    body: JSON.stringify({ issue }),
  });
}

export async function listCapyIssueComments(
  apiKey: string,
  code: string,
  signal?: AbortSignal,
): Promise<Array<{ id: string; body?: string | undefined; text?: string | undefined; authorName?: string | undefined; createdAt?: string | undefined }>> {
  const data = await capyFetchJson<unknown>(
    apiKey,
    `/issues/${encodeURIComponent(code)}/comments`,
    { method: "GET", signal: signal ?? null },
  );
  return extractArray(data, "items", "comments");
}

export async function commentOnCapyIssue(
  apiKey: string,
  code: string,
  body: string,
): Promise<unknown> {
  return capyFetchJson(apiKey, `/issues/${encodeURIComponent(code)}/comments`, {
    method: "POST",
    body: JSON.stringify({ body }),
  });
}

// ---------------------------------------------------------------------------
// Reviews & Rules
// ---------------------------------------------------------------------------

export async function listCapyReviewRules(
  apiKey: string,
  signal?: AbortSignal,
): Promise<CapyReviewRule[]> {
  const data = await capyFetchJson<unknown>(apiKey, "/review-rules", {
    method: "GET",
    signal: signal ?? null,
  });
  return extractArray<CapyReviewRule>(data, "items", "rules");
}

export async function getCapyReviewSettings(
  apiKey: string,
  repo: string,
  signal?: AbortSignal,
): Promise<Record<string, unknown>> {
  return capyFetchJson<Record<string, unknown>>(
    apiKey,
    `/review-settings?repo=${encodeURIComponent(repo)}`,
    { method: "GET", signal: signal ?? null },
  );
}

export function parseGitHubPrReference(input: string): { repo: string; prNumber: number } | null {
  const trimmed = input.trim();
  if (!trimmed) return null;
  const urlMatch = trimmed.match(/github\.com\/([^/\s]+\/[^/\s]+)\/pull\/(\d+)/i);
  if (urlMatch?.[1] && urlMatch?.[2]) {
    return { repo: urlMatch[1].replace(/\.git$/i, ""), prNumber: Number(urlMatch[2]) };
  }
  const shortMatch = trimmed.match(/^([^/\s]+\/[^#\s]+)#(\d+)$/);
  if (shortMatch?.[1] && shortMatch?.[2]) {
    return { repo: shortMatch[1], prNumber: Number(shortMatch[2]) };
  }
  return null;
}

export async function createCapyReviewRule(
  apiKey: string,
  input: { body: string; scopes?: string[] | undefined; file?: string | undefined; status?: string | undefined },
): Promise<CapyReviewRule> {
  return capyFetchJson<CapyReviewRule>(apiKey, "/review-rules", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export async function deleteCapyReviewRule(apiKey: string, id: string): Promise<unknown> {
  return capyFetchJson(apiKey, `/review-rules/${encodeURIComponent(id)}`, { method: "DELETE" });
}

export async function updateCapyReviewSettings(
  apiKey: string,
  input: {
    repo: string;
    autoReview?: boolean | undefined;
    postingThreshold?: string | undefined;
    postInvestigate?: boolean | undefined;
    postNotes?: boolean | undefined;
    postStatusCheck?: boolean | undefined;
  },
): Promise<Record<string, unknown>> {
  return capyFetchJson<Record<string, unknown>>(apiKey, "/review-settings", {
    method: "PUT",
    body: JSON.stringify(input),
  });
}

export async function listCapyReviewIgnorePaths(
  apiKey: string,
  signal?: AbortSignal,
): Promise<Array<{ id: string; repo?: string | undefined; patterns?: string[] | undefined }>> {
  const data = await capyFetchJson<unknown>(apiKey, "/review-filters/ignore-paths", {
    method: "GET",
    signal: signal ?? null,
  });
  return extractArray(data, "items", "ignorePaths");
}

export async function createCapyReviewIgnorePath(
  apiKey: string,
  repo: string,
  patterns: string[],
): Promise<unknown> {
  return capyFetchJson(apiKey, "/review-filters/ignore-paths", {
    method: "POST",
    body: JSON.stringify({ repo, patterns }),
  });
}

export async function deleteCapyReviewIgnorePath(apiKey: string, id: string): Promise<unknown> {
  return capyFetchJson(apiKey, `/review-filters/ignore-paths/${encodeURIComponent(id)}`, {
    method: "DELETE",
  });
}

export async function getCapyReviewPull(
  apiKey: string,
  repo: string,
  prNumber: number,
  signal?: AbortSignal,
): Promise<Record<string, unknown>> {
  return capyFetchJson<Record<string, unknown>>(
    apiKey,
    `/reviews/pulls?repo=${encodeURIComponent(repo)}&prNumber=${encodeURIComponent(String(prNumber))}`,
    { method: "GET", signal: signal ?? null },
  );
}

export async function getCapyReviewRound(
  apiKey: string,
  requestId: string,
  signal?: AbortSignal,
): Promise<Record<string, unknown>> {
  return capyFetchJson<Record<string, unknown>>(
    apiKey,
    `/reviews/rounds/${encodeURIComponent(requestId)}`,
    { method: "GET", signal: signal ?? null },
  );
}

export async function startCapyReview(
  apiKey: string,
  input: {
    repo: string;
    prNumber: number;
    model?: string | undefined;
    effort?: string | undefined;
    forceRefresh?: boolean | undefined;
  },
): Promise<Record<string, unknown>> {
  const payload: Record<string, unknown> = { repo: input.repo, prNumber: input.prNumber };
  if (input.model) payload.model = input.model;
  if (input.effort) payload.effort = input.effort;
  if (input.forceRefresh) payload.forceRefresh = true;
  return capyFetchJson<Record<string, unknown>>(apiKey, "/reviews", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

// ---------------------------------------------------------------------------
// Automations
// ---------------------------------------------------------------------------

export async function listCapyAutomations(
  apiKey: string,
  signal?: AbortSignal,
): Promise<CapyAutomation[]> {
  const data = await capyFetchJson<unknown>(apiKey, "/automations", {
    method: "GET",
    signal: signal ?? null,
  });
  return extractArray<CapyAutomation>(data, "items", "automations");
}

export async function toggleCapyAutomation(
  apiKey: string,
  automationId: string,
  enable: boolean,
): Promise<unknown> {
  return capyFetchJson(
    apiKey,
    `/automations/${encodeURIComponent(automationId)}/${enable ? "enable" : "disable"}`,
    { method: "POST", body: JSON.stringify({}) },
  );
}

export async function triggerCapyAutomation(
  apiKey: string,
  automationId: string,
  requestId?: string,
): Promise<unknown> {
  return capyFetchJson(apiKey, `/automations/${encodeURIComponent(automationId)}/trigger`, {
    method: "POST",
    body: JSON.stringify({
      requestId: requestId ?? `t3-auto-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`,
    }),
  });
}

export async function listCapyAutomationRuns(
  apiKey: string,
  automationId: string,
  signal?: AbortSignal,
): Promise<CapyAutomationRun[]> {
  const data = await capyFetchJson<unknown>(
    apiKey,
    `/automations/${encodeURIComponent(automationId)}/runs`,
    { method: "GET", signal: signal ?? null },
  );
  return extractArray<CapyAutomationRun>(data, "items", "runs");
}

export async function createCapyAutomation(
  apiKey: string,
  input: {
    projectId: string;
    name: string;
    prompt: string;
    triggers: Array<Record<string, unknown>>;
    description?: string | undefined;
    model?: CapyModelSelection | undefined;
    machineSize?: CapyMachineSize | undefined;
    dock?: string | undefined;
    enabled?: boolean | undefined;
  },
): Promise<CapyAutomation> {
  const payload: Record<string, unknown> = {
    requestId: `t3-auto-create-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`,
    projectId: input.projectId,
    name: input.name,
    prompt: input.prompt,
    triggers: input.triggers,
  };
  if (input.description?.trim()) payload.description = input.description.trim();
  if (input.model) payload.model = input.model;
  if (input.dock) payload.dock = input.dock;
  else if (input.machineSize) payload.machineSize = input.machineSize;
  if (input.enabled !== undefined) payload.enabled = input.enabled;
  return capyFetchJson<CapyAutomation>(apiKey, "/automations", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function deleteCapyAutomation(apiKey: string, automationId: string): Promise<unknown> {
  return capyFetchJson(apiKey, `/automations/${encodeURIComponent(automationId)}/delete`, {
    method: "POST",
    body: JSON.stringify({}),
  });
}

export async function restoreCapyAutomation(apiKey: string, automationId: string): Promise<unknown> {
  return capyFetchJson(apiKey, `/automations/${encodeURIComponent(automationId)}/restore`, {
    method: "POST",
    body: JSON.stringify({}),
  });
}

export async function rotateCapyAutomationWebhook(
  apiKey: string,
  automationId: string,
): Promise<Record<string, unknown>> {
  return capyFetchJson<Record<string, unknown>>(
    apiKey,
    `/automations/${encodeURIComponent(automationId)}/webhook/rotate`,
    { method: "POST", body: JSON.stringify({}) },
  );
}

export async function listCapyAutomationBatches(
  apiKey: string,
  automationId: string,
  signal?: AbortSignal,
): Promise<Array<Record<string, unknown>>> {
  const data = await capyFetchJson<unknown>(
    apiKey,
    `/automations/${encodeURIComponent(automationId)}/batches`,
    { method: "GET", signal: signal ?? null },
  );
  return extractArray(data, "items", "batches");
}

export async function flushCapyAutomationBatch(
  apiKey: string,
  automationId: string,
  batchId: string,
): Promise<unknown> {
  return capyFetchJson(
    apiKey,
    `/automations/${encodeURIComponent(automationId)}/batches/${encodeURIComponent(batchId)}/flush`,
    { method: "POST", body: JSON.stringify({}) },
  );
}

export async function cancelCapyAutomationBatch(
  apiKey: string,
  automationId: string,
  batchId: string,
): Promise<unknown> {
  return capyFetchJson(
    apiKey,
    `/automations/${encodeURIComponent(automationId)}/batches/${encodeURIComponent(batchId)}/cancel`,
    { method: "POST", body: JSON.stringify({}) },
  );
}

export async function cancelCapyAutomationRun(
  apiKey: string,
  automationId: string,
  runId: string,
): Promise<unknown> {
  return capyFetchJson(
    apiKey,
    `/automations/${encodeURIComponent(automationId)}/runs/${encodeURIComponent(runId)}/cancel`,
    { method: "POST", body: JSON.stringify({}) },
  );
}

// ---------------------------------------------------------------------------
// Sorting, Deduplication, Formatting & T3 ACP Cross-Linking
// ---------------------------------------------------------------------------

export function resolveCapyThreadActivityMs(t: CapyThread): number {
  const parse = (iso: string | null | undefined) => {
    if (!iso) return 0;
    const ms = Date.parse(iso);
    return Number.isFinite(ms) ? ms : 0;
  };
  return Math.max(parse(t.lastActivityAt), parse(t.updatedAt), parse(t.createdAt));
}

export function dedupeAndSortCapyThreads(threads: readonly CapyThread[]): CapyThread[] {
  const byId = new Map<string, CapyThread>();
  for (const t of threads) {
    if (!t?.id) continue;
    const prev = byId.get(t.id);
    if (!prev) {
      byId.set(t.id, t);
    } else {
      const nextTs = resolveCapyThreadActivityMs(t);
      const prevTs = resolveCapyThreadActivityMs(prev);
      byId.set(t.id, nextTs >= prevTs ? { ...prev, ...t } : { ...t, ...prev });
    }
  }
  return [...byId.values()].sort(
    (a, b) => resolveCapyThreadActivityMs(b) - resolveCapyThreadActivityMs(a),
  );
}

export function mergeCapyMessages(
  existing: readonly CapyMessage[],
  incoming: readonly CapyMessage[],
): CapyMessage[] {
  const out = [...existing];
  const idxById = new Map<string, number>();
  for (let i = 0; i < out.length; i++) {
    const id = out[i]?.id;
    if (id) idxById.set(id, i);
  }
  for (const m of incoming) {
    if (!m?.id) continue;
    const idx = idxById.get(m.id);
    if (idx !== undefined) {
      out[idx] = { ...out[idx]!, ...m };
    } else {
      idxById.set(m.id, out.length);
      out.push(m);
    }
  }
  return out;
}

export function formatCapyRelativeTime(iso: string | null | undefined, nowMs = Date.now()): string {
  if (!iso) return "";
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) return "";
  const sec = Math.max(0, Math.floor((nowMs - ts) / 1000));
  if (sec < 45) return "now";
  const min = Math.floor(sec / 60);
  if (min < 60) return `${min}m`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return `${hr}h`;
  const day = Math.floor(hr / 24);
  if (day < 30) return `${day}d`;
  return `${Math.floor(day / 30)}mo`;
}

export interface CapyT3AcpCandidate {
  key: string;
  id: string;
  environmentId: string;
  title: string;
  projectName: string;
  providerInstanceId?: string | null | undefined;
  activeProviderThreadId?: string | null | undefined;
  groupId?: string | null | undefined;
  groupName?: string | null | undefined;
  updatedAtMs: number;
}

export interface CapyToT3AcpLink {
  t3ThreadKey: string;
  t3ThreadId: string;
  environmentId: string;
  projectName: string;
  groupId: string | null;
  groupName: string | null;
}

export function buildCapyToT3AcpLinkMap(
  capyThreads: readonly CapyThread[],
  t3Threads: readonly CapyT3AcpCandidate[],
  acpSessionToCapyId?: Readonly<Record<string, string>>,
): Map<string, CapyToT3AcpLink> {
  const capyT3 = t3Threads.filter((t) =>
    (t.providerInstanceId ?? "").toLowerCase().includes("capy"),
  );
  const byCapyThreadId = new Map<string, CapyT3AcpCandidate>();
  const byTitle = new Map<string, CapyT3AcpCandidate[]>();

  for (const t of capyT3) {
    if (t.activeProviderThreadId) {
      const mapped = acpSessionToCapyId?.[t.activeProviderThreadId] || t.activeProviderThreadId;
      byCapyThreadId.set(mapped, t);
    }
    const norm = t.title.trim().toLowerCase();
    if (norm && norm !== "untitled thread") {
      const list = byTitle.get(norm) ?? [];
      list.push(t);
      byTitle.set(norm, list);
    }
  }

  const out = new Map<string, CapyToT3AcpLink>();
  for (const ct of capyThreads) {
    const exact = byCapyThreadId.get(ct.id);
    if (exact) {
      out.set(ct.id, {
        t3ThreadKey: exact.key,
        t3ThreadId: exact.id,
        environmentId: exact.environmentId,
        projectName: exact.projectName,
        groupId: exact.groupId ?? null,
        groupName: exact.groupName ?? null,
      });
      continue;
    }
    const normTitle = (ct.title ?? "").trim().toLowerCase();
    if (!normTitle) continue;
    const candidates = byTitle.get(normTitle);
    // Only use title fallback when unambiguous (single match)
    if (candidates && candidates.length === 1 && candidates[0]) {
      const best = candidates[0];
      out.set(ct.id, {
        t3ThreadKey: best.key,
        t3ThreadId: best.id,
        environmentId: best.environmentId,
        projectName: best.projectName,
        groupId: best.groupId ?? null,
        groupName: best.groupName ?? null,
      });
    }
  }
  return out;
}

export function exportCapyThreadAsMarkdown(
  thread: CapyThread,
  messages: readonly CapyMessage[],
): string {
  const lines: string[] = [
    `# ${thread.title || thread.id}`,
    "",
    `- **Thread ID:** \`${thread.id}\``,
    `- **URL:** ${capyThreadWebUrl(thread.id)}`,
    `- **Status:** ${thread.status}`,
    "",
  ];
  for (const m of messages) {
    const who =
      m.source === "user"
        ? m.authorName || "User"
        : m.source === "assistant"
          ? m.model
            ? `Capy (${m.model})`
            : "Capy"
          : `Tool (${m.tool || "tool"})`;
    lines.push(`## ${who}${m.createdAt ? ` · ${m.createdAt}` : ""}`);
    lines.push("");
    if (m.text) {
      lines.push(m.text);
      lines.push("");
    }
  }
  return lines.join("\n").trim() + "\n";
}
