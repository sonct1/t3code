/**
 * Hoplite Platform REST + SSE + Streamable HTTP ACP client, device-local credential
 * storage, ttyd terminal framing helpers, and T3 Code ACP cross-linking helpers
 * for the T3 Code Custom Frontend.
 *
 * OpenAPI spec: https://hoplite.sh/openapi.json
 * ACP docs:     https://hoplite.sh/docs/cli/acp.md
 * Events docs:  https://hoplite.sh/docs/factory/events.md
 *
 * Security note: Any pasted Personal API key is persisted exclusively in a
 * device-local localStorage key (`t3code:hoplite-api:v1`, never inside
 * `useCustomWorkspaceStore` which syncs via `:3774`). When using local CLI auth,
 * `:3774` injects the member CLI key from `~/.config/hoplite/credentials.json`
 * server-side and never exposes the raw secret to browser JS.
 */

export const HOPLITE_API_BASE = "https://api.hoplite.sh/api";
export const HOPLITE_ACP_URL = "https://api.hoplite.sh/acp";
export const HOPLITE_WEB_BASE = "https://app.hoplite.sh";
export const HOPLITE_LOCAL_CONFIG_STORAGE_KEY = "t3code:hoplite-api:v1";

export type HopliteAuthMode = "cli" | "key" | "hybrid";
export type HopliteSpeed = "standard" | "fast" | "ultrafast";
export type HopliteDeliveryMode = "steer" | "queue";

export interface HopliteLocalConfig {
  authMode: HopliteAuthMode;
  apiKey: string;
  liveStream: boolean;
  defaultProjectId: string;
}

export const DEFAULT_HOPLITE_LOCAL_CONFIG: HopliteLocalConfig = {
  authMode: "cli",
  apiKey: "",
  liveStream: true,
  defaultProjectId: "",
};

export interface HopliteCliWorkspaceSummary {
  orgId: string;
  orgName: string | null;
  orgSlug: string | null;
  createdAt: string | null;
  expiresAt: string | null;
  keyPrefix: string;
  terminalEligible: boolean;
}

export interface HopliteCliAuthStatus {
  configured: boolean;
  cliInstalled: boolean;
  workspaces: HopliteCliWorkspaceSummary[];
  selectedOrgId: string | null;
  defaultProjectId: string;
  terminalEligible: boolean;
  credentialFormatError: string | null;
}

export interface HopliteTerminalErrorInfo {
  status: number;
  reason: string;
  error: string;
  updatedAt: string;
}

export interface HopliteProject {
  id: string;
  name: string;
  slug?: string | undefined;
  description?: string | null | undefined;
  defaultBranch?: string | null | undefined;
  defaultModel?: string | null | undefined;
  repositories?: Array<{
    id?: string | undefined;
    fullName?: string | undefined;
    repoFullName?: string | undefined;
    defaultBranch?: string | undefined;
    [key: string]: unknown;
  }> | undefined;
  createdAt?: string | undefined;
  updatedAt?: string | undefined;
  [key: string]: unknown;
}

export interface HopliteModelInfo {
  id: string;
  name?: string | undefined;
  label?: string | undefined;
  provider?: string | undefined;
  supportsFast?: boolean | undefined;
  reasoningLevels?: string[] | undefined;
  defaultReasoning?: string | undefined;
  contextWindow?: number | undefined;
  [key: string]: unknown;
}

export interface HopliteThread {
  id: string;
  projectId?: string | null | undefined;
  projectName?: string | null | undefined;
  title?: string | null | undefined;
  titleVersion?: number | undefined;
  archiveVersion?: number | undefined;
  version?: number | undefined;
  status?: string | undefined;
  archived?: boolean | undefined;
  repoFullName?: string | null | undefined;
  branch?: string | null | undefined;
  model?: string | null | undefined;
  reasoning?: string | null | undefined;
  speed?: HopliteSpeed | string | null | undefined;
  spendLimitMicros?: number | null | undefined;
  activeRunId?: string | null | undefined;
  pullRequest?: {
    id?: string | undefined;
    number?: number | undefined;
    url?: string | undefined;
    title?: string | undefined;
    state?: string | undefined;
    draft?: boolean | undefined;
    [key: string]: unknown;
  } | null | undefined;
  createdAt?: string | undefined;
  updatedAt?: string | undefined;
  lastActivityAt?: string | null | undefined;
  [key: string]: unknown;
}

export interface HopliteMessageAttachment {
  id?: string | undefined;
  artifactId?: string | undefined;
  name?: string | undefined;
  filename?: string | undefined;
  mimeType?: string | undefined;
  contentType?: string | undefined;
  uri?: string | undefined;
  url?: string | undefined;
  [key: string]: unknown;
}

export interface HopliteMessage {
  id: string;
  role: "user" | "assistant" | "agent" | "system" | "tool" | string;
  kind?: string | undefined;
  content?: string | unknown;
  text?: string | undefined;
  author?: { id?: string | undefined; name?: string | null | undefined } | null | undefined;
  viewer?: boolean | undefined;
  model?: string | null | undefined;
  runId?: string | null | undefined;
  createdAt?: string | undefined;
  attachments?: HopliteMessageAttachment[] | undefined;
  toolCalls?: HopliteToolActivity[] | undefined;
  metadata?: Record<string, unknown> | undefined;
  isDraft?: boolean | undefined;
  draftRevision?: number | undefined;
  [key: string]: unknown;
}

export interface HopliteDiffFile {
  path: string;
  previousPath?: string | undefined;
  state?: "added" | "modified" | "deleted" | "renamed" | string | undefined;
  additions?: number | undefined;
  deletions?: number | undefined;
  patch?: string | undefined;
  truncated?: boolean | undefined;
  truncatedReason?: string | undefined;
  byteSize?: number | undefined;
  sha?: string | undefined;
}

export interface HopliteThreadDiff {
  threadId?: string | undefined;
  mode?: string | undefined;
  effectiveMode?: string | undefined;
  source?: string | undefined;
  isFallback?: boolean | undefined;
  unavailableReason?: string | null | undefined;
  files: HopliteDiffFile[];
  stats?: {
    files?: number | undefined;
    additions?: number | undefined;
    deletions?: number | undefined;
  } | undefined;
  rawPatch?: string | undefined;
}

export interface HopliteRun {
  id: string;
  status: string;
  model?: string | null | undefined;
  reasoning?: string | null | undefined;
  speed?: string | null | undefined;
  startedAt?: string | null | undefined;
  completedAt?: string | null | undefined;
  createdAt?: string | undefined;
  error?: string | null | undefined;
  [key: string]: unknown;
}

export interface HopliteToolActivity {
  id?: string | undefined;
  toolCallId?: string | undefined;
  name?: string | undefined;
  title?: string | undefined;
  description?: string | undefined;
  target?: string | undefined;
  kind?: string | undefined;
  status?: string | undefined;
  rawInput?: unknown;
  input?: unknown;
  output?: string | unknown;
  outputTruncated?: boolean | undefined;
  diff?: string | undefined;
  startedAt?: string | undefined;
  completedAt?: string | undefined;
  [key: string]: unknown;
}

export interface HopliteRunFailure {
  code?: string | undefined;
  category?: string | undefined;
  title?: string | undefined;
  message?: string | undefined;
  error?: string | undefined;
  retriable?: boolean | undefined;
  runId?: string | undefined;
  ledger?: {
    availableMicros?: number | undefined;
    spentMicros?: number | undefined;
    shortfallMicros?: number | undefined;
  } | undefined;
  actions?: Array<{ id?: string | undefined; label: string; url?: string | undefined }> | undefined;
  [key: string]: unknown;
}

export interface HopliteQuestionOption {
  label: string;
  description?: string | undefined;
  preview?: string | undefined;
}

export interface HopliteQuestionItem {
  id?: string | undefined;
  header?: string | undefined;
  question?: string | undefined;
  prompt?: string | undefined;
  multiSelect?: boolean | undefined;
  allowOther?: boolean | undefined;
  options?: HopliteQuestionOption[] | undefined;
}

export interface HoplitePendingQuestion {
  id: string;
  runId?: string | undefined;
  prompt?: string | undefined;
  text?: string | undefined;
  questions?: HopliteQuestionItem[] | undefined;
  createdAt?: string | undefined;
  [key: string]: unknown;
}

export interface HopliteCheckpoint {
  id?: string | undefined;
  checkpointId?: string | undefined;
  messageId?: string | undefined;
  runId?: string | undefined;
  preview?: string | undefined;
  summary?: string | undefined;
  createdAt?: string | undefined;
  [key: string]: unknown;
}

export interface HoplitePreviewPort {
  name?: string | undefined;
  port: number;
  status?: string | undefined;
  url?: string | undefined;
  webUrl?: string | undefined;
}

export interface HoplitePreviewState {
  status: string;
  reason?: string | null | undefined;
  url?: string | null | undefined;
  webUrl?: string | null | undefined;
  ports?: HoplitePreviewPort[] | undefined;
  [key: string]: unknown;
}

export interface HoplitePullRequestStatus {
  id?: string | undefined;
  number?: number | undefined;
  title?: string | undefined;
  url?: string | undefined;
  repoFullName?: string | undefined;
  state?: string | undefined;
  draft?: boolean | undefined;
  headSha?: string | undefined;
  baseRef?: string | undefined;
  headRef?: string | undefined;
  mergeable?: string | boolean | undefined;
  mergeQueued?: boolean | undefined;
  canMerge?: boolean | undefined;
  defaultMergeMethod?: string | undefined;
  mergeMethods?: Array<{ method: string; label: string }> | undefined;
  verdict?: { kind?: string | undefined; label?: string | undefined } | undefined;
  checks?: {
    total?: number | undefined;
    completed?: number | undefined;
    succeeded?: number | undefined;
    failing?: number | undefined;
    running?: number | undefined;
    available?: boolean | undefined;
  } | undefined;
  checkRuns?: Array<{
    name: string;
    status?: string | undefined;
    conclusion?: string | null | undefined;
    url?: string | null | undefined;
  }> | undefined;
  [key: string]: unknown;
}

export interface HoplitePrComment {
  id: string;
  author?: string | { login?: string | undefined; name?: string | undefined } | undefined;
  body?: string | undefined;
  path?: string | undefined;
  line?: number | null | undefined;
  createdAt?: string | undefined;
  resolved?: boolean | undefined;
  [key: string]: unknown;
}

export interface HoplitePrReviewLoop {
  enabled: boolean;
  autoMerge?: boolean | undefined;
  status?: string | undefined;
  passCount?: number | undefined;
  blockedReason?: string | null | undefined;
  [key: string]: unknown;
}

export interface HopliteThreadUsage {
  used?: number | undefined;
  size?: number | undefined;
  inputTokens?: number | undefined;
  outputTokens?: number | undefined;
  runCount?: number | undefined;
  modelId?: string | undefined;
  totalUsd?: number | undefined;
  llmUsd?: number | undefined;
  vmUsd?: number | undefined;
  totalCostMicros?: number | undefined;
  llmCostMicros?: number | undefined;
  vmCostMicros?: number | undefined;
  costMicros?: number | undefined;
  spendLimitMicros?: number | null | undefined;
  costBreakdown?: {
    totalUsd?: number | undefined;
    llmUsd?: number | undefined;
    vmUsd?: number | undefined;
    vmStatus?: string | undefined;
    spendLimitUsd?: number | null | undefined;
    byok?: boolean | undefined;
    gateway?: boolean | undefined;
  } | undefined;
  [key: string]: unknown;
}

export interface HopliteSwarm {
  id: string;
  name?: string | undefined;
  emoji?: string | undefined;
  purpose?: string | null | undefined;
  status?: string | undefined;
  archived?: boolean | undefined;
  shared?: boolean | undefined;
  model?: string | undefined;
  reasoning?: string | undefined;
  speed?: string | undefined;
  version?: number | undefined;
  activeRunId?: string | null | undefined;
  childCount?: number | undefined;
  homeProjectId?: string | null | undefined;
  createdAt?: string | undefined;
  updatedAt?: string | undefined;
  [key: string]: unknown;
}

export interface HopliteAutomation {
  id: string;
  projectId?: string | undefined;
  name: string;
  title?: string | null | undefined;
  prompt?: string | undefined;
  enabled?: boolean | undefined;
  isDraft?: boolean | undefined;
  triggerKind?: string | undefined;
  schedule?:
    | string
    | { mode?: string | undefined; expression?: string | undefined; timezone?: string | undefined }
    | null
    | undefined;
  repoFullName?: string | null | undefined;
  modelId?: string | null | undefined;
  lastRunAt?: string | null | undefined;
  lastStatus?: string | null | undefined;
  [key: string]: unknown;
}

export interface HopliteQueuedMessage {
  messageId: string;
  clientMessageId?: string | null | undefined;
  text: string;
  author?: { id?: string | undefined; name?: string | null | undefined } | null | undefined;
  viewer?: boolean | undefined;
  createdAt?: string | undefined;
  attachments?: HopliteMessageAttachment[] | undefined;
}

export interface HoplitePermissionRequest {
  requestId: string | number;
  sessionId: string;
  title: string;
  description?: string | undefined;
  toolCallId?: string | undefined;
  options: Array<{ optionId: string; name: string; kind?: string | undefined }>;
}

export interface HopliteSandboxExecResult {
  exitCode: number;
  stdout: string;
  stderr: string;
  truncated?: { stdout?: boolean | undefined; stderr?: boolean | undefined } | undefined;
  durationMs?: number | undefined;
}

export interface HopliteEventFrame {
  id?: string | undefined;
  type: string;
  orgId?: string | undefined;
  projectId?: string | undefined;
  threadId?: string | undefined;
  runId?: string | undefined;
  sequence?: string | number | undefined;
  occurredAt?: string | undefined;
  cursor?: string | undefined;
  data?: Record<string, unknown> | undefined;
  /** Draft snapshot payload when emitted on a thread-filtered SSE stream. */
  draft?: {
    messageId: string;
    revision: number;
    text?: string | undefined;
    role?: string | undefined;
    removed?: boolean | undefined;
  } | undefined;
  isHeartbeat?: boolean | undefined;
}

export class HopliteApiError extends Error {
  readonly status: number;
  readonly code?: string | undefined;
  readonly retryAfterSec?: number | undefined;
  readonly details?: unknown;

  constructor(
    message: string,
    status: number,
    code?: string,
    retryAfterSec?: number,
    details?: unknown,
  ) {
    super(message);
    this.name = "HopliteApiError";
    this.status = status;
    this.code = code;
    this.retryAfterSec = retryAfterSec;
    this.details = details;
  }
}

// ---------------------------------------------------------------------------
// Local Proxy & Endpoint Resolution
// ---------------------------------------------------------------------------

export function resolveHopliteProxyBase(): string {
  if (typeof window === "undefined") return "http://127.0.0.1:3774";
  if (window.location.port === "3774") {
    return "";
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
    return "http://127.0.0.1:3774";
  }
  if (host.endsWith(".ts.net")) {
    return `https://${host}:3774`;
  }
  return "";
}

export function resolveHopliteRestUrl(path: string): string {
  const cleanPath = path.startsWith("/") ? path : `/${path}`;
  const proxyBase = resolveHopliteProxyBase();
  if (proxyBase !== "" || (typeof window !== "undefined" && window.location.port === "3774")) {
    return `${proxyBase}/api/hoplite-proxy${cleanPath}`;
  }
  return `${HOPLITE_API_BASE}${cleanPath}`;
}

export function resolveHopliteAcpUrl(projectId?: string | null): string {
  const qs = projectId ? `?projectId=${encodeURIComponent(projectId)}` : "";
  const proxyBase = resolveHopliteProxyBase();
  if (proxyBase !== "" || (typeof window !== "undefined" && window.location.port === "3774")) {
    return `${proxyBase}/api/hoplite-acp-proxy${qs}`;
  }
  return `${HOPLITE_ACP_URL}${qs}`;
}

export function resolveHopliteCliAuthUrl(subpath = ""): string {
  const proxyBase = resolveHopliteProxyBase();
  return `${proxyBase}/api/hoplite-cli-auth${subpath}`;
}

export function resolveHopliteTerminalStatusUrl(threadId: string): string {
  const proxyBase = resolveHopliteProxyBase();
  return `${proxyBase}/api/hoplite-terminal-status/${encodeURIComponent(threadId)}`;
}

export function resolveHopliteTerminalWsUrl(threadId: string): string {
  if (typeof window !== "undefined" && window.location.port === "3774") {
    const wsProto = window.location.protocol === "https:" ? "wss:" : "ws:";
    return `${wsProto}//${window.location.host}/api/hoplite-terminal-ws/${encodeURIComponent(threadId)}`;
  }
  return `ws://127.0.0.1:3774/api/hoplite-terminal-ws/${encodeURIComponent(threadId)}`;
}

export function hopliteThreadWebUrl(threadId: string, tab?: string): string {
  const base = `${HOPLITE_WEB_BASE}/threads/${encodeURIComponent(threadId)}`;
  return tab ? `${base}?tab=${encodeURIComponent(tab)}` : base;
}

// ---------------------------------------------------------------------------
// Local Config Storage (Device-Local Only)
// ---------------------------------------------------------------------------

export function loadHopliteLocalConfig(): HopliteLocalConfig {
  try {
    if (typeof window === "undefined" || !window.localStorage) {
      return { ...DEFAULT_HOPLITE_LOCAL_CONFIG };
    }
    const raw = window.localStorage.getItem(HOPLITE_LOCAL_CONFIG_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_HOPLITE_LOCAL_CONFIG };
    const parsed = JSON.parse(raw) as Partial<HopliteLocalConfig>;
    const authMode: HopliteAuthMode =
      parsed.authMode === "cli" || parsed.authMode === "key" || parsed.authMode === "hybrid"
        ? parsed.authMode
        : DEFAULT_HOPLITE_LOCAL_CONFIG.authMode;
    return {
      authMode,
      apiKey: typeof parsed.apiKey === "string" ? parsed.apiKey.trim() : "",
      liveStream: typeof parsed.liveStream === "boolean" ? parsed.liveStream : true,
      defaultProjectId:
        typeof parsed.defaultProjectId === "string" ? parsed.defaultProjectId.trim() : "",
    };
  } catch {
    return { ...DEFAULT_HOPLITE_LOCAL_CONFIG };
  }
}

export function saveHopliteLocalConfig(config: HopliteLocalConfig): HopliteLocalConfig {
  const normalized: HopliteLocalConfig = {
    authMode:
      config.authMode === "cli" || config.authMode === "key" || config.authMode === "hybrid"
        ? config.authMode
        : "cli",
    apiKey: config.apiKey.trim(),
    liveStream: Boolean(config.liveStream),
    defaultProjectId: config.defaultProjectId.trim(),
  };
  try {
    if (typeof window !== "undefined" && window.localStorage) {
      window.localStorage.setItem(HOPLITE_LOCAL_CONFIG_STORAGE_KEY, JSON.stringify(normalized));
    }
  } catch {
    // Ignore quota errors
  }
  return normalized;
}

export function clearHopliteLocalKey(): HopliteLocalConfig {
  const current = loadHopliteLocalConfig();
  return saveHopliteLocalConfig({ ...current, apiKey: "" });
}

// ---------------------------------------------------------------------------
// Auth Header Builder & Core HTTP Helper
// ---------------------------------------------------------------------------

export interface HopliteRequestAuth {
  authMode: HopliteAuthMode;
  apiKey?: string | undefined;
  /** Force CLI credential injection via :3774 (required for sandbox/exec). */
  preferCliKey?: boolean | undefined;
}

export function buildHopliteAuthHeaders(auth: HopliteRequestAuth): Record<string, string> {
  const trimmedKey = (auth.apiKey ?? "").trim();
  if (auth.preferCliKey && (auth.authMode === "cli" || auth.authMode === "hybrid")) {
    return { "X-Hoplite-Auth-Mode": "cli" };
  }
  if (auth.authMode === "key") {
    return trimmedKey ? { Authorization: `Bearer ${trimmedKey}` } : {};
  }
  if (auth.authMode === "hybrid") {
    if (trimmedKey) return { Authorization: `Bearer ${trimmedKey}` };
    return { "X-Hoplite-Auth-Mode": "cli" };
  }
  return { "X-Hoplite-Auth-Mode": "cli" };
}

export function createUuid(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === "x" ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

export function normalizeHopliteReasoningInput(
  reasoning?: string | { mode: string } | null,
): { mode: string } | undefined {
  if (!reasoning) return undefined;
  if (typeof reasoning === "object" && typeof reasoning.mode === "string") {
    const mode = reasoning.mode.trim();
    return mode ? { mode } : undefined;
  }
  if (typeof reasoning === "string") {
    const mode = reasoning.trim();
    return mode ? { mode } : undefined;
  }
  return undefined;
}

export function createIdempotencyKey(prefix = "t3hop"): string {
  const rand =
    typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
      ? crypto.randomUUID().replace(/-/g, "")
      : `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 12)}`;
  return `${prefix}_${rand}`.slice(0, 64);
}

async function hopliteFetchJson<T>(
  auth: HopliteRequestAuth,
  path: string,
  options: {
    method?: string | undefined;
    body?: unknown;
    idempotencyKey?: string | undefined;
    signal?: AbortSignal | undefined;
    query?: Record<string, string | number | boolean | null | undefined> | undefined;
  } = {},
): Promise<T> {
  const method = (options.method ?? "GET").toUpperCase();
  const params = new URLSearchParams();
  if (options.query) {
    for (const [k, v] of Object.entries(options.query)) {
      if (v !== undefined && v !== null && v !== "") {
        params.set(k, String(v));
      }
    }
  }
  const qs = params.toString();
  const fullPath = qs ? `${path}${path.includes("?") ? "&" : "?"}${qs}` : path;
  const url = resolveHopliteRestUrl(fullPath);

  const headers: Record<string, string> = {
    Accept: "application/json",
    ...buildHopliteAuthHeaders(auth),
  };
  if (options.body !== undefined) {
    headers["Content-Type"] = "application/json";
  }
  if (options.idempotencyKey) {
    headers["Idempotency-Key"] = options.idempotencyKey;
  } else if (method !== "GET" && method !== "HEAD") {
    headers["Idempotency-Key"] = createIdempotencyKey();
  }

  const res = await fetch(url, {
    method,
    headers,
    ...(options.body !== undefined ? { body: JSON.stringify(options.body) } : {}),
    ...(options.signal ? { signal: options.signal } : {}),
  });

  const retryHeader = res.headers.get("retry-after") ?? res.headers.get("x-retry-after");
  const retryAfterSec = retryHeader ? Number.parseInt(retryHeader, 10) : undefined;

  if (res.status === 204) {
    return {} as T;
  }

  const ct = res.headers.get("content-type") ?? "";
  let payload: unknown;
  if (ct.includes("application/json")) {
    payload = await res.json().catch(() => null);
  } else {
    payload = await res.text().catch(() => "");
  }

  if (!res.ok) {
    let msg = `Hoplite API error (${res.status})`;
    let code: string | undefined;
    if (payload && typeof payload === "object") {
      const rec = payload as Record<string, unknown>;
      if (typeof rec.error === "string") msg = rec.error;
      else if (rec.error && typeof rec.error === "object") {
        const errObj = rec.error as Record<string, unknown>;
        if (typeof errObj.message === "string") msg = errObj.message;
        if (typeof errObj.code === "string") code = errObj.code;
      }
      if (typeof rec.message === "string") msg = rec.message;
      if (typeof rec.code === "string") code = rec.code;
      if (Array.isArray(rec.issues) && rec.issues.length > 0) {
        const details = rec.issues
          .slice(0, 3)
          .map((it) => {
            if (!it || typeof it !== "object") return String(it);
            const item = it as Record<string, unknown>;
            const pathStr = Array.isArray(item.path) ? item.path.join(".") : "";
            const m = typeof item.message === "string" ? item.message : JSON.stringify(item);
            return pathStr ? `${pathStr}: ${m}` : m;
          })
          .join("; ");
        msg = `${msg} (${details})`;
      } else if (typeof rec.detail === "string" && rec.detail.trim()) {
        msg = `${msg}: ${rec.detail.trim()}`;
      }
    } else if (typeof payload === "string" && payload.trim()) {
      msg = payload.trim().slice(0, 300);
    }
    throw new HopliteApiError(
      msg,
      res.status,
      code,
      Number.isFinite(retryAfterSec) ? retryAfterSec : undefined,
      payload,
    );
  }

  return payload as T;
}

// ---------------------------------------------------------------------------
// Local CLI Auth Helpers (:3774 loopback endpoints)
// ---------------------------------------------------------------------------

export interface HopliteCliAuthCheckResult {
  status: HopliteCliAuthStatus | null;
  error: string | null;
  endpoint: string;
}

export async function checkHopliteCliAuthStatus(): Promise<HopliteCliAuthCheckResult> {
  const endpoint = resolveHopliteCliAuthUrl();
  try {
    const res = await fetch(endpoint, { method: "GET" });
    if (!res.ok) {
      const text = await res.text().catch(() => "");
      let detail = text.trim().slice(0, 200);
      try {
        const parsed = JSON.parse(text) as { error?: string };
        if (typeof parsed.error === "string") detail = parsed.error;
      } catch {
        // raw text fallback
      }
      return {
        status: null,
        error: `CLI auth check failed (HTTP ${res.status} from ${endpoint}): ${detail || "request rejected"}`,
        endpoint,
      };
    }
    const ct = res.headers.get("content-type") ?? "";
    if (!ct.includes("application/json")) {
      return {
        status: null,
        error: `Unexpected non-JSON response from ${endpoint} (check that :3774 proxy is reachable)`,
        endpoint,
      };
    }
    const status = (await res.json()) as HopliteCliAuthStatus;
    return { status, error: null, endpoint };
  } catch (err) {
    return {
      status: null,
      error: `Cannot reach ${endpoint}: ${err instanceof Error ? err.message : String(err)}`,
      endpoint,
    };
  }
}

export async function fetchHopliteCliAuthStatus(): Promise<HopliteCliAuthStatus | null> {
  const res = await checkHopliteCliAuthStatus();
  return res.status;
}

export async function saveHopliteDefaultProject(projectId: string): Promise<string> {
  const res = await fetch(resolveHopliteCliAuthUrl("/default-project"), {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ projectId }),
  });
  if (!res.ok) {
    throw new HopliteApiError(`Failed to save default project (${res.status})`, res.status);
  }
  const data = (await res.json()) as { defaultProjectId?: string };
  return data.defaultProjectId ?? "";
}

export async function saveHopliteSelectedWorkspace(orgId: string): Promise<string | null> {
  const res = await fetch(resolveHopliteCliAuthUrl("/workspace"), {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ orgId }),
  });
  if (!res.ok) {
    throw new HopliteApiError(`Failed to save selected workspace (${res.status})`, res.status);
  }
  const data = (await res.json()) as { selectedOrgId?: string | null };
  return data.selectedOrgId ?? null;
}

export async function fetchHopliteTerminalLastError(
  threadId: string,
): Promise<HopliteTerminalErrorInfo | null> {
  try {
    const res = await fetch(resolveHopliteTerminalStatusUrl(threadId), {
      method: "GET",
      headers: { Accept: "application/json" },
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { lastError?: HopliteTerminalErrorInfo | null };
    return data.lastError ?? null;
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------------
// Normalizers for Heterogeneous API Envelopes
// ---------------------------------------------------------------------------

function extractArray<T>(data: unknown, ...keys: string[]): T[] {
  if (Array.isArray(data)) return data as T[];
  if (data && typeof data === "object") {
    const rec = data as Record<string, unknown>;
    for (const k of keys) {
      if (Array.isArray(rec[k])) return rec[k] as T[];
    }
    if (rec.data && typeof rec.data === "object") {
      const inner = rec.data as Record<string, unknown>;
      for (const k of keys) {
        if (Array.isArray(inner[k])) return inner[k] as T[];
      }
    }
  }
  return [];
}

// ---------------------------------------------------------------------------
// Discovery, Billing, Projects & GitHub Source Control
// ---------------------------------------------------------------------------

export async function getHopliteCapabilities(auth: HopliteRequestAuth) {
  return hopliteFetchJson<Record<string, unknown>>(auth, "/capabilities");
}

export async function listHopliteModelProviders(auth: HopliteRequestAuth): Promise<{
  models: HopliteModelInfo[];
  raw: Record<string, unknown>;
}> {
  const raw = await hopliteFetchJson<Record<string, unknown>>(auth, "/model-providers");
  const models: HopliteModelInfo[] = [];
  const direct = extractArray<HopliteModelInfo>(raw, "models", "items");
  if (direct.length > 0) {
    for (const m of direct) {
      const caps = (m.capabilities && typeof m.capabilities === "object"
        ? (m.capabilities as Record<string, unknown>)
        : null);
      models.push({
        ...m,
        supportsFast:
          m.supportsFast ?? (typeof caps?.supportsFast === "boolean" ? caps.supportsFast : undefined),
        reasoningLevels:
          m.reasoningLevels ??
          (Array.isArray(caps?.reasoningLevels) ? (caps.reasoningLevels as string[]) : undefined),
        contextWindow:
          m.contextWindow ??
          (typeof caps?.contextWindowTokens === "number" ? caps.contextWindowTokens : undefined),
      });
    }
  } else {
    const providers = extractArray<Record<string, unknown>>(raw, "providers", "modelProviders");
    for (const p of providers) {
      const provName = typeof p.name === "string" ? p.name : typeof p.id === "string" ? p.id : undefined;
      const pModels = extractArray<HopliteModelInfo>(p, "models");
      for (const m of pModels) {
        models.push({ ...m, provider: m.provider ?? provName });
      }
    }
  }
  return { models, raw };
}

export async function getHopliteBillingPlan(auth: HopliteRequestAuth) {
  const data = await hopliteFetchJson<Record<string, unknown>>(auth, "/billing/plan");
  return (data.plan && typeof data.plan === "object" ? data.plan : data) as Record<string, unknown>;
}

export async function getHopliteBillingSummary(auth: HopliteRequestAuth) {
  const data = await hopliteFetchJson<Record<string, unknown>>(auth, "/billing/summary");
  return (
    data.billing && typeof data.billing === "object" ? data.billing : data
  ) as Record<string, unknown>;
}

export async function getHopliteOrgUsage(auth: HopliteRequestAuth) {
  const data = await hopliteFetchJson<Record<string, unknown>>(auth, "/usage");
  return (data.usage && typeof data.usage === "object" ? data.usage : data) as Record<string, unknown>;
}

export async function listHopliteProjects(auth: HopliteRequestAuth): Promise<HopliteProject[]> {
  const data = await hopliteFetchJson<unknown>(auth, "/projects");
  return extractArray<HopliteProject>(data, "projects", "items");
}

export async function createHopliteProject(
  auth: HopliteRequestAuth,
  input: { name: string; description?: string | undefined },
): Promise<HopliteProject> {
  const data = await hopliteFetchJson<Record<string, unknown>>(auth, "/projects", {
    method: "POST",
    body: input,
  });
  return (data.project ?? data) as HopliteProject;
}

export async function updateHopliteProject(
  auth: HopliteRequestAuth,
  projectId: string,
  patch: Record<string, unknown>,
) {
  return hopliteFetchJson<Record<string, unknown>>(
    auth,
    `/projects/${encodeURIComponent(projectId)}`,
    { method: "PATCH", body: patch },
  );
}

export async function deleteHopliteProject(auth: HopliteRequestAuth, projectId: string) {
  return hopliteFetchJson<Record<string, unknown>>(
    auth,
    `/projects/${encodeURIComponent(projectId)}`,
    { method: "DELETE" },
  );
}

export async function listHopliteGithubInstallations(auth: HopliteRequestAuth) {
  const data = await hopliteFetchJson<unknown>(auth, "/source-control/github/installations");
  return extractArray<Record<string, unknown>>(data, "installations", "items");
}

export async function listHopliteGithubRepositories(auth: HopliteRequestAuth) {
  const data = await hopliteFetchJson<unknown>(auth, "/source-control/github/repositories");
  return extractArray<Record<string, unknown>>(data, "repositories", "repos", "items");
}

export async function listHopliteGithubRepoBranches(auth: HopliteRequestAuth, repoId: string) {
  const data = await hopliteFetchJson<unknown>(
    auth,
    `/source-control/github/repositories/${encodeURIComponent(repoId)}/branches`,
  );
  return extractArray<Record<string, unknown>>(data, "branches", "items");
}

export async function inspectHopliteGithubRepo(auth: HopliteRequestAuth, repoId: string) {
  return hopliteFetchJson<Record<string, unknown>>(
    auth,
    `/source-control/github/repositories/${encodeURIComponent(repoId)}/inspect`,
  );
}

export async function getHopliteProjectRepositories(auth: HopliteRequestAuth, projectId: string) {
  const data = await hopliteFetchJson<unknown>(
    auth,
    `/projects/${encodeURIComponent(projectId)}/repositories`,
  );
  return extractArray<Record<string, unknown>>(data, "repositories", "repos", "items");
}

export async function setHopliteProjectRepositories(
  auth: HopliteRequestAuth,
  projectId: string,
  repositories: unknown,
) {
  return hopliteFetchJson<Record<string, unknown>>(
    auth,
    `/projects/${encodeURIComponent(projectId)}/repositories`,
    { method: "PUT", body: repositories },
  );
}

// ---------------------------------------------------------------------------
// Project Env Vars, MCP Servers, Org Skills, Linear, PR Settings, Webhooks
// ---------------------------------------------------------------------------

export async function listHopliteProjectEnvVars(auth: HopliteRequestAuth, projectId: string) {
  const data = await hopliteFetchJson<unknown>(
    auth,
    `/projects/${encodeURIComponent(projectId)}/env-vars`,
  );
  return extractArray<Record<string, unknown>>(data, "envVars", "variables", "items");
}

export async function setHopliteProjectEnvVar(
  auth: HopliteRequestAuth,
  projectId: string,
  key: string,
  value: string,
) {
  return hopliteFetchJson<Record<string, unknown>>(
    auth,
    `/projects/${encodeURIComponent(projectId)}/env-vars/${encodeURIComponent(key)}`,
    { method: "PUT", body: { value, clientOperationId: createIdempotencyKey("env") } },
  );
}

export async function deleteHopliteProjectEnvVar(
  auth: HopliteRequestAuth,
  projectId: string,
  key: string,
) {
  return hopliteFetchJson<Record<string, unknown>>(
    auth,
    `/projects/${encodeURIComponent(projectId)}/env-vars/${encodeURIComponent(key)}`,
    { method: "DELETE" },
  );
}

export async function listHopliteMcpServers(auth: HopliteRequestAuth) {
  const data = await hopliteFetchJson<unknown>(auth, "/mcp/servers");
  return extractArray<Record<string, unknown>>(data, "servers", "mcpServers", "items");
}

export async function createHopliteMcpServer(
  auth: HopliteRequestAuth,
  body: Record<string, unknown>,
) {
  return hopliteFetchJson<Record<string, unknown>>(auth, "/mcp/servers", {
    method: "POST",
    body,
  });
}

export async function deleteHopliteMcpServer(auth: HopliteRequestAuth, serverId: string) {
  return hopliteFetchJson<Record<string, unknown>>(
    auth,
    `/mcp/servers/${encodeURIComponent(serverId)}`,
    { method: "DELETE" },
  );
}

export async function listHopliteOrgSkills(auth: HopliteRequestAuth) {
  const data = await hopliteFetchJson<unknown>(auth, "/org/skills");
  return extractArray<Record<string, unknown>>(data, "skills", "items");
}

export async function createHopliteOrgSkill(
  auth: HopliteRequestAuth,
  body: Record<string, unknown>,
) {
  return hopliteFetchJson<Record<string, unknown>>(auth, "/org/skills", {
    method: "POST",
    body,
  });
}

export async function deleteHopliteOrgSkill(auth: HopliteRequestAuth, skillId: string) {
  return hopliteFetchJson<Record<string, unknown>>(
    auth,
    `/org/skills/${encodeURIComponent(skillId)}`,
    { method: "DELETE" },
  );
}

export async function getHopliteLinearStatus(auth: HopliteRequestAuth, projectId?: string) {
  return hopliteFetchJson<Record<string, unknown>>(auth, "/linear/status", {
    query: projectId ? { projectId } : undefined,
  });
}

export async function listHoplitePrAutofixTriggers(auth: HopliteRequestAuth) {
  return hopliteFetchJson<Record<string, unknown>>(auth, "/orgs/pr-review-autofix-triggers");
}

export async function listHopliteWebhooks(auth: HopliteRequestAuth) {
  const data = await hopliteFetchJson<unknown>(auth, "/webhooks");
  return extractArray<Record<string, unknown>>(data, "webhooks", "items");
}

export async function createHopliteWebhook(
  auth: HopliteRequestAuth,
  body: Record<string, unknown>,
) {
  return hopliteFetchJson<Record<string, unknown>>(auth, "/webhooks", {
    method: "POST",
    body,
  });
}

export async function deleteHopliteWebhook(auth: HopliteRequestAuth, webhookId: string) {
  return hopliteFetchJson<Record<string, unknown>>(
    auth,
    `/webhooks/${encodeURIComponent(webhookId)}`,
    { method: "DELETE" },
  );
}

// ---------------------------------------------------------------------------
// Threads, Messages, Runs, Activity, Questions, Checkpoints, Diff, Previews
// ---------------------------------------------------------------------------

function normalizeHopliteThread(raw: HopliteThread): HopliteThread {
  const rec = raw as Record<string, unknown>;
  const archivedAt = typeof rec.archivedAt === "string" && rec.archivedAt.length > 0;
  const modelId = typeof rec.modelId === "string" ? rec.modelId : null;
  return {
    ...raw,
    archived: raw.archived ?? archivedAt,
    model: raw.model ?? modelId,
  };
}

export async function listHopliteThreads(
  auth: HopliteRequestAuth,
  params: {
    projectId?: string | undefined;
    status?: string | undefined;
    archived?: boolean | undefined;
    q?: string | undefined;
    limit?: number | undefined;
    cursor?: string | undefined;
  } = {},
): Promise<{ threads: HopliteThread[]; nextCursor?: string | undefined }> {
  const data = await hopliteFetchJson<Record<string, unknown>>(auth, "/threads", {
    query: {
      projectId: params.projectId,
      status: params.status,
      archived: params.archived,
      q: params.q,
      limit: params.limit ?? 50,
      cursor: params.cursor,
    },
  });
  const threads = extractArray<HopliteThread>(data, "threads", "items").map(normalizeHopliteThread);
  const nextCursor =
    typeof data.nextCursor === "string"
      ? data.nextCursor
      : typeof data.cursor === "string"
        ? data.cursor
        : undefined;
  return { threads, nextCursor };
}

export async function getHopliteThread(
  auth: HopliteRequestAuth,
  threadId: string,
): Promise<HopliteThread> {
  const data = await hopliteFetchJson<Record<string, unknown>>(
    auth,
    `/threads/${encodeURIComponent(threadId)}`,
  );
  return normalizeHopliteThread((data.thread ?? data) as HopliteThread);
}

export interface HopliteCreateThreadInput {
  projectId: string;
  prompt: string;
  title?: string | undefined;
  model?: string | undefined;
  reasoning?: string | { mode: string } | undefined;
  speed?: HopliteSpeed | undefined;
  spendLimitMicros?: number | undefined;
  autoMerge?: boolean | undefined;
  initialAttachmentTickets?: string[] | undefined;
  clientOperationId?: string | undefined;
}

export function buildCreateThreadPayload(
  input: HopliteCreateThreadInput,
  opId: string,
): Record<string, unknown> {
  const body: Record<string, unknown> = {
    projectId: input.projectId.trim(),
    prompt: input.prompt,
    clientOperationId: opId,
  };
  const title = input.title?.trim();
  if (title) body.title = title;
  const model = input.model?.trim();
  if (model) body.model = model;
  const reasoning = normalizeHopliteReasoningInput(input.reasoning);
  if (reasoning) body.reasoning = reasoning;
  if (input.speed) body.speed = input.speed;
  if (typeof input.spendLimitMicros === "number" && input.spendLimitMicros > 0) {
    body.spendLimitMicros = Math.round(input.spendLimitMicros);
  }
  if (typeof input.autoMerge === "boolean") body.autoMerge = input.autoMerge;
  if (input.initialAttachmentTickets && input.initialAttachmentTickets.length > 0) {
    body.initialAttachmentTickets = input.initialAttachmentTickets;
  }
  return body;
}

export async function createHopliteThread(
  auth: HopliteRequestAuth,
  input: HopliteCreateThreadInput,
): Promise<HopliteThread> {
  const opId = input.clientOperationId ?? createIdempotencyKey("thread");
  const data = await hopliteFetchJson<Record<string, unknown>>(auth, "/threads", {
    method: "POST",
    idempotencyKey: opId,
    body: buildCreateThreadPayload(input, opId),
  });
  return normalizeHopliteThread((data.thread ?? data) as HopliteThread);
}

export async function updateHopliteThread(
  auth: HopliteRequestAuth,
  threadId: string,
  patch: {
    title?: string | undefined;
    archived?: boolean | undefined;
    status?: string | undefined;
    spendLimitMicros?: number | null | undefined;
    expectedTitleVersion?: number | undefined;
    expectedArchiveVersion?: number | undefined;
  },
) {
  return hopliteFetchJson<Record<string, unknown>>(
    auth,
    `/threads/${encodeURIComponent(threadId)}`,
    {
      method: "PATCH",
      body: { ...patch, clientOperationId: createIdempotencyKey("patch") },
    },
  );
}

export async function listHopliteThreadMessages(
  auth: HopliteRequestAuth,
  threadId: string,
  params: { cursor?: string | undefined; limit?: number | undefined; activityLimit?: number | undefined } = {},
): Promise<{ messages: HopliteMessage[]; nextCursor?: string | undefined }> {
  const data = await hopliteFetchJson<Record<string, unknown>>(
    auth,
    `/threads/${encodeURIComponent(threadId)}/messages`,
    {
      query: {
        cursor: params.cursor,
        limit: params.limit ?? 100,
        activityLimit: params.activityLimit ?? 100,
      },
    },
  );
  const messages = extractArray<HopliteMessage>(data, "messages", "items");
  const nextCursor = typeof data.nextCursor === "string" ? data.nextCursor : undefined;
  return { messages, nextCursor };
}

export async function postHopliteThreadMessage(
  auth: HopliteRequestAuth,
  threadId: string,
  input: {
    content: string;
    model?: string | undefined;
    attachments?: Array<{ artifactId: string; contentType: string; name?: string | undefined }> | undefined;
    clientMessageId?: string | undefined;
  },
) {
  const clientMessageId = input.clientMessageId ?? createIdempotencyKey("msg");
  const body: Record<string, unknown> = {
    content: input.content,
    clientMessageId,
  };
  if (input.model?.trim()) body.model = input.model.trim();
  if (input.attachments && input.attachments.length > 0) {
    body.attachments = input.attachments.map((att) => ({
      artifactId: att.artifactId,
      contentType: att.contentType,
      ...(att.name ? { name: att.name } : {}),
    }));
  }
  return hopliteFetchJson<Record<string, unknown>>(
    auth,
    `/threads/${encodeURIComponent(threadId)}/messages`,
    {
      method: "POST",
      idempotencyKey: clientMessageId,
      body,
    },
  );
}

export async function exportHopliteThread(
  auth: HopliteRequestAuth,
  threadId: string,
  format: "markdown" | "json" = "markdown",
): Promise<string> {
  const res = await fetch(
    resolveHopliteRestUrl(`/threads/${encodeURIComponent(threadId)}/export?format=${format}`),
    {
      method: "GET",
      headers: buildHopliteAuthHeaders(auth),
    },
  );
  if (!res.ok) {
    throw new HopliteApiError(`Export failed (${res.status})`, res.status);
  }
  return await res.text();
}

export async function listHopliteThreadRuns(
  auth: HopliteRequestAuth,
  threadId: string,
): Promise<HopliteRun[]> {
  const data = await hopliteFetchJson<unknown>(
    auth,
    `/threads/${encodeURIComponent(threadId)}/runs`,
  );
  return extractArray<HopliteRun>(data, "runs", "items");
}

export async function getHopliteThreadRunState(auth: HopliteRequestAuth, threadId: string) {
  return hopliteFetchJson<Record<string, unknown>>(
    auth,
    `/threads/${encodeURIComponent(threadId)}/run-state`,
  );
}

export async function getHopliteActiveRun(auth: HopliteRequestAuth, threadId: string) {
  return hopliteFetchJson<Record<string, unknown>>(
    auth,
    `/threads/${encodeURIComponent(threadId)}/active-run`,
  );
}

export async function getHopliteRunActivity(
  auth: HopliteRequestAuth,
  threadId: string,
  runId: string,
): Promise<HopliteToolActivity[]> {
  const data = await hopliteFetchJson<unknown>(
    auth,
    `/threads/${encodeURIComponent(threadId)}/runs/${encodeURIComponent(runId)}/activity`,
  );
  return extractArray<HopliteToolActivity>(data, "activity", "items", "tools");
}

export async function getHopliteRunFailure(
  auth: HopliteRequestAuth,
  threadId: string,
  runId: string,
): Promise<HopliteRunFailure | null> {
  try {
    const data = await hopliteFetchJson<Record<string, unknown>>(
      auth,
      `/threads/${encodeURIComponent(threadId)}/runs/${encodeURIComponent(runId)}/failure`,
    );
    const detail =
      data.detail && typeof data.detail === "object"
        ? data.detail
        : data.failure && typeof data.failure === "object"
          ? data.failure
          : data;
    return detail as HopliteRunFailure;
  } catch (err) {
    if (err instanceof HopliteApiError && err.status === 404) return null;
    throw err;
  }
}

export async function stopHopliteThreadRun(
  auth: HopliteRequestAuth,
  threadId: string,
  runId: string,
) {
  return hopliteFetchJson<Record<string, unknown>>(
    auth,
    `/threads/${encodeURIComponent(threadId)}/stop`,
    {
      method: "POST",
      body: { runId, clientOperationId: createIdempotencyKey("stop") },
    },
  );
}

export async function retryHopliteThread(auth: HopliteRequestAuth, threadId: string) {
  return hopliteFetchJson<Record<string, unknown>>(
    auth,
    `/threads/${encodeURIComponent(threadId)}/retry`,
    { method: "POST", body: { clientOperationId: createIdempotencyKey("retry") } },
  );
}

export async function compactHopliteThread(auth: HopliteRequestAuth, threadId: string) {
  return hopliteFetchJson<Record<string, unknown>>(
    auth,
    `/threads/${encodeURIComponent(threadId)}/compact`,
    { method: "POST", body: { clientOperationId: createIdempotencyKey("compact") } },
  );
}

export async function listHopliteThreadQuestions(
  auth: HopliteRequestAuth,
  threadId: string,
): Promise<HoplitePendingQuestion[]> {
  const data = await hopliteFetchJson<unknown>(
    auth,
    `/threads/${encodeURIComponent(threadId)}/questions`,
  );
  return extractArray<HoplitePendingQuestion>(data, "questions", "items");
}

export async function answerHopliteThreadQuestion(
  auth: HopliteRequestAuth,
  threadId: string,
  questionId: string,
  payload: { answer: string } | { answers: Record<string, string> | null },
) {
  return hopliteFetchJson<Record<string, unknown>>(
    auth,
    `/threads/${encodeURIComponent(threadId)}/questions/${encodeURIComponent(questionId)}`,
    { method: "POST", body: payload },
  );
}

export async function getHopliteThreadDiff(
  auth: HopliteRequestAuth,
  threadId: string,
): Promise<HopliteThreadDiff> {
  const data = await hopliteFetchJson<Record<string, unknown>>(
    auth,
    `/threads/${encodeURIComponent(threadId)}/diff`,
  );
  if (typeof data.diff === "string") {
    return { files: [], rawPatch: data.diff };
  }
  if (data.diff && typeof data.diff === "object") {
    const d = data.diff as Record<string, unknown>;
    return {
      threadId: typeof d.threadId === "string" ? d.threadId : threadId,
      mode: typeof d.mode === "string" ? d.mode : undefined,
      effectiveMode: typeof d.effectiveMode === "string" ? d.effectiveMode : undefined,
      source: typeof d.source === "string" ? d.source : undefined,
      isFallback: typeof d.isFallback === "boolean" ? d.isFallback : undefined,
      unavailableReason: typeof d.unavailableReason === "string" ? d.unavailableReason : null,
      files: Array.isArray(d.files) ? (d.files as HopliteDiffFile[]) : [],
      stats:
        d.stats && typeof d.stats === "object"
          ? (d.stats as { files?: number; additions?: number; deletions?: number })
          : undefined,
    };
  }
  return {
    files: Array.isArray(data.files) ? (data.files as HopliteDiffFile[]) : [],
    rawPatch: typeof data.patch === "string" ? data.patch : undefined,
  };
}

export async function listHopliteThreadCheckpoints(
  auth: HopliteRequestAuth,
  threadId: string,
): Promise<HopliteCheckpoint[]> {
  const data = await hopliteFetchJson<unknown>(
    auth,
    `/threads/${encodeURIComponent(threadId)}/checkpoints`,
  );
  return extractArray<HopliteCheckpoint>(data, "checkpoints", "items");
}

export async function restoreHopliteCheckpoint(
  auth: HopliteRequestAuth,
  threadId: string,
  checkpointId: string,
) {
  return hopliteFetchJson<Record<string, unknown>>(
    auth,
    `/threads/${encodeURIComponent(threadId)}/checkpoints/${encodeURIComponent(checkpointId)}/restore`,
    { method: "POST", body: { clientOperationId: createIdempotencyKey("restore") } },
  );
}

export async function getHopliteWorkspaceRecovery(auth: HopliteRequestAuth, threadId: string) {
  return hopliteFetchJson<Record<string, unknown>>(
    auth,
    `/threads/${encodeURIComponent(threadId)}/workspace/recovery`,
  );
}

export async function triggerHopliteWorkspaceRecovery(
  auth: HopliteRequestAuth,
  threadId: string,
  body: Record<string, unknown>,
) {
  return hopliteFetchJson<Record<string, unknown>>(
    auth,
    `/threads/${encodeURIComponent(threadId)}/workspace/recovery`,
    { method: "POST", body },
  );
}

export async function getHopliteThreadUsage(
  auth: HopliteRequestAuth,
  threadId: string,
): Promise<HopliteThreadUsage> {
  const data = await hopliteFetchJson<Record<string, unknown>>(
    auth,
    `/threads/${encodeURIComponent(threadId)}/usage`,
  );
  return (data.usage ?? data) as HopliteThreadUsage;
}

/**
 * Presign + unsigned PUT + confirm attachment upload.
 * For new-thread attachments, pass `threadId = "initial"`, `projectId`, and `initialClientOperationId`.
 * Never forwards Hoplite credentials to the presigned storage URL.
 */
export async function uploadHopliteAttachment(
  auth: HopliteRequestAuth,
  options: {
    threadId: string; // actual threadId or "initial"
    file: File;
    projectId?: string | undefined;
    initialClientOperationId?: string | undefined;
  },
): Promise<{ ticket: string; artifactId?: string | undefined; contentType: string; name: string }> {
  const contentType = options.file.type || "application/octet-stream";
  const presign = await hopliteFetchJson<Record<string, unknown>>(
    auth,
    `/threads/${encodeURIComponent(options.threadId)}/attachments/presign`,
    {
      method: "POST",
      query: options.projectId ? { projectId: options.projectId } : undefined,
      body: {
        filename: options.file.name,
        contentType,
        byteSize: options.file.size,
        ...(options.initialClientOperationId
          ? { initialClientOperationId: options.initialClientOperationId }
          : {}),
      },
    },
  );

  const uploadObj = (presign.upload ?? presign) as Record<string, unknown>;
  const uploadUrl =
    typeof uploadObj.uploadUrl === "string"
      ? uploadObj.uploadUrl
      : typeof uploadObj.url === "string"
        ? uploadObj.url
        : "";
  const uploadMethod = typeof uploadObj.method === "string" ? uploadObj.method : "PUT";
  const uploadContentType =
    typeof uploadObj.contentType === "string" ? uploadObj.contentType : contentType;
  const ticket =
    typeof presign.ticket === "string"
      ? presign.ticket
      : typeof uploadObj.ticket === "string"
        ? uploadObj.ticket
        : "";
  const presignedArtifactId =
    typeof uploadObj.artifactId === "string" ? uploadObj.artifactId : undefined;

  if (!uploadUrl || !ticket) {
    throw new HopliteApiError("Attachment presign response missing upload URL or ticket", 502);
  }

  // Upload directly to presigned storage WITHOUT Hoplite API credentials
  const putRes = await fetch(uploadUrl, {
    method: uploadMethod,
    headers: { "Content-Type": uploadContentType },
    body: options.file,
  });
  if (!putRes.ok) {
    throw new HopliteApiError(`Presigned upload failed (${putRes.status})`, putRes.status);
  }

  const confirmed = await hopliteFetchJson<Record<string, unknown>>(
    auth,
    `/threads/${encodeURIComponent(options.threadId)}/attachments/confirm`,
    {
      method: "POST",
      query: options.projectId ? { projectId: options.projectId } : undefined,
      body: {
        ticket,
        ...(options.initialClientOperationId
          ? { initialClientOperationId: options.initialClientOperationId }
          : {}),
      },
    },
  );

  const attObj =
    confirmed.attachment && typeof confirmed.attachment === "object"
      ? (confirmed.attachment as Record<string, unknown>)
      : confirmed;
  const artifactId =
    typeof attObj.id === "string"
      ? attObj.id
      : typeof attObj.artifactId === "string"
        ? attObj.artifactId
        : presignedArtifactId;
  const finalContentType =
    typeof attObj.contentType === "string" ? attObj.contentType : uploadContentType;
  return { ticket, artifactId, contentType: finalContentType, name: options.file.name };
}

export async function getHopliteThreadPreview(
  auth: HopliteRequestAuth,
  threadId: string,
): Promise<HoplitePreviewState> {
  const data = await hopliteFetchJson<Record<string, unknown>>(
    auth,
    `/threads/${encodeURIComponent(threadId)}/preview`,
  );
  return (data.preview ?? data) as HoplitePreviewState;
}

export async function startHopliteThreadPreview(
  auth: HopliteRequestAuth,
  threadId: string,
): Promise<HoplitePreviewState> {
  const data = await hopliteFetchJson<Record<string, unknown>>(
    auth,
    `/threads/${encodeURIComponent(threadId)}/preview/start`,
    { method: "POST", body: {} },
  );
  return (data.preview ?? data) as HoplitePreviewState;
}

// ---------------------------------------------------------------------------
// Pull Requests & Review Auto-Fix Loop
// ---------------------------------------------------------------------------

export async function getHoplitePrStatus(
  auth: HopliteRequestAuth,
  threadId: string,
): Promise<HoplitePullRequestStatus | null> {
  try {
    const data = await hopliteFetchJson<Record<string, unknown>>(
      auth,
      `/threads/${encodeURIComponent(threadId)}/pr/status`,
    );
    const pr = (data.pullRequest ?? data.pr ?? data) as HoplitePullRequestStatus | null;
    if (!pr || (!pr.number && !pr.url && !pr.id)) return null;
    return pr;
  } catch (err) {
    if (err instanceof HopliteApiError && err.status === 404) return null;
    throw err;
  }
}

export async function createHoplitePr(
  auth: HopliteRequestAuth,
  threadId: string,
  input: { title?: string | undefined; body?: string | undefined; draft?: boolean | undefined } = {},
) {
  return hopliteFetchJson<Record<string, unknown>>(
    auth,
    `/threads/${encodeURIComponent(threadId)}/pr`,
    {
      method: "POST",
      body: { ...input, clientOperationId: createIdempotencyKey("pr") },
    },
  );
}

export async function markHoplitePrReady(auth: HopliteRequestAuth, threadId: string) {
  return hopliteFetchJson<Record<string, unknown>>(
    auth,
    `/threads/${encodeURIComponent(threadId)}/pr/ready`,
    { method: "POST", body: {} },
  );
}

export async function listHoplitePrComments(
  auth: HopliteRequestAuth,
  threadId: string,
): Promise<HoplitePrComment[]> {
  try {
    const data = await hopliteFetchJson<unknown>(
      auth,
      `/threads/${encodeURIComponent(threadId)}/pr/comments`,
    );
    return extractArray<HoplitePrComment>(data, "comments", "items");
  } catch (err) {
    if (err instanceof HopliteApiError && err.status === 404) return [];
    throw err;
  }
}

export async function mergeHoplitePr(
  auth: HopliteRequestAuth,
  threadId: string,
  input: {
    expectedHeadSha: string;
    mergeMethod?: string | undefined;
    pullRequestId?: string | undefined;
  },
) {
  return hopliteFetchJson<Record<string, unknown>>(
    auth,
    `/threads/${encodeURIComponent(threadId)}/pr/merge`,
    {
      method: "POST",
      body: { ...input, clientOperationId: createIdempotencyKey("merge") },
    },
  );
}

export async function getHoplitePrReviewLoop(
  auth: HopliteRequestAuth,
  threadId: string,
): Promise<HoplitePrReviewLoop | null> {
  try {
    const data = await hopliteFetchJson<Record<string, unknown>>(
      auth,
      `/threads/${encodeURIComponent(threadId)}/pr/review-loop`,
    );
    return (data.reviewLoop ?? data) as HoplitePrReviewLoop;
  } catch (err) {
    if (err instanceof HopliteApiError && err.status === 404) return null;
    throw err;
  }
}

export async function updateHoplitePrReviewLoop(
  auth: HopliteRequestAuth,
  threadId: string,
  patch: { enabled?: boolean | undefined; autoMerge?: boolean | undefined },
): Promise<HoplitePrReviewLoop> {
  const data = await hopliteFetchJson<Record<string, unknown>>(
    auth,
    `/threads/${encodeURIComponent(threadId)}/pr/review-loop`,
    {
      method: "PATCH",
      body: { ...patch, clientOperationId: createIdempotencyKey("loop") },
    },
  );
  return (data.reviewLoop ?? data) as HoplitePrReviewLoop;
}

// ---------------------------------------------------------------------------
// Swarms (Member / Personal Key Only)
// ---------------------------------------------------------------------------

export async function getHopliteSwarmsCapabilities(auth: HopliteRequestAuth) {
  return hopliteFetchJson<Record<string, unknown>>(auth, "/swarms/capabilities");
}

export async function listHopliteSwarms(auth: HopliteRequestAuth): Promise<HopliteSwarm[]> {
  const data = await hopliteFetchJson<unknown>(auth, "/swarms");
  return extractArray<HopliteSwarm>(data, "swarms", "items");
}

export async function getHopliteSwarm(auth: HopliteRequestAuth, swarmId: string) {
  return hopliteFetchJson<Record<string, unknown>>(
    auth,
    `/swarms/${encodeURIComponent(swarmId)}`,
  );
}

export async function createHopliteSwarm(
  auth: HopliteRequestAuth,
  input: {
    name: string;
    emoji: string;
    model: string;
    shared: boolean;
    purpose?: string | undefined;
    homeProjectId?: string | undefined;
    reasoning?: string | { mode: string } | undefined;
    speed?: HopliteSpeed | undefined;
  },
) {
  const opId = createIdempotencyKey("swarm");
  const reasoning = normalizeHopliteReasoningInput(input.reasoning);
  const body: Record<string, unknown> = {
    name: input.name.trim(),
    emoji: input.emoji.trim() || "🐝",
    model: input.model.trim(),
    shared: Boolean(input.shared),
    clientOperationId: opId,
  };
  if (input.purpose?.trim()) body.purpose = input.purpose.trim();
  if (input.homeProjectId?.trim()) body.homeProjectId = input.homeProjectId.trim();
  if (reasoning) body.reasoning = reasoning;
  if (input.speed) body.speed = input.speed;
  return hopliteFetchJson<Record<string, unknown>>(auth, "/swarms", {
    method: "POST",
    idempotencyKey: opId,
    body,
  });
}

export async function promoteThreadsToHopliteSwarm(
  auth: HopliteRequestAuth,
  input: {
    emoji: string;
    model: string;
    threadIds: string[];
    reasoning?: string | { mode: string } | undefined;
  },
) {
  const opId = createIdempotencyKey("promote");
  const reasoning = normalizeHopliteReasoningInput(input.reasoning);
  const body: Record<string, unknown> = {
    emoji: input.emoji.trim() || "🐝",
    model: input.model.trim(),
    threadIds: input.threadIds,
    clientOperationId: opId,
  };
  if (reasoning) body.reasoning = reasoning;
  return hopliteFetchJson<Record<string, unknown>>(auth, "/swarms/promote", {
    method: "POST",
    idempotencyKey: opId,
    body,
  });
}

export async function sendHopliteSwarmMessage(
  auth: HopliteRequestAuth,
  swarmId: string,
  input: { content: string; projectId?: string | undefined; delivery?: HopliteDeliveryMode | undefined },
) {
  const clientMessageId = createUuid();
  const body: Record<string, unknown> = {
    content: input.content,
    clientMessageId,
  };
  if (input.projectId?.trim()) body.projectId = input.projectId.trim();
  if (input.delivery) body.delivery = input.delivery;
  return hopliteFetchJson<Record<string, unknown>>(
    auth,
    `/swarms/${encodeURIComponent(swarmId)}/messages`,
    {
      method: "POST",
      idempotencyKey: clientMessageId,
      body,
    },
  );
}

export async function stopHopliteSwarm(auth: HopliteRequestAuth, swarmId: string, runId?: string) {
  return hopliteFetchJson<Record<string, unknown>>(
    auth,
    `/swarms/${encodeURIComponent(swarmId)}/stop`,
    { method: "POST", body: runId ? { runId } : {} },
  );
}

export async function listHopliteSwarmChildren(
  auth: HopliteRequestAuth,
  swarmId: string,
): Promise<HopliteThread[]> {
  const data = await hopliteFetchJson<unknown>(
    auth,
    `/swarms/${encodeURIComponent(swarmId)}/children`,
  );
  return extractArray<HopliteThread>(data, "children", "threads", "items");
}

export async function getHopliteSwarmUsage(auth: HopliteRequestAuth, swarmId: string) {
  return hopliteFetchJson<Record<string, unknown>>(
    auth,
    `/swarms/${encodeURIComponent(swarmId)}/usage`,
  );
}

export async function restoreHopliteSwarmThreads(auth: HopliteRequestAuth, swarmId: string) {
  return hopliteFetchJson<Record<string, unknown>>(
    auth,
    `/swarms/${encodeURIComponent(swarmId)}/restore-threads`,
    { method: "POST", body: {} },
  );
}

// ---------------------------------------------------------------------------
// Automations
// ---------------------------------------------------------------------------

export async function listHopliteAutomations(
  auth: HopliteRequestAuth,
  projectId: string,
): Promise<HopliteAutomation[]> {
  const data = await hopliteFetchJson<unknown>(
    auth,
    `/projects/${encodeURIComponent(projectId)}/automations`,
  );
  return extractArray<HopliteAutomation>(data, "automations", "items");
}

export async function createHopliteAutomation(
  auth: HopliteRequestAuth,
  projectId: string,
  input: {
    name: string;
    triggerKind: "schedule" | "webhook";
    prompt: string;
    schedule?: string | undefined;
    timezone?: string | undefined;
    enabled?: boolean | undefined;
    repoFullName?: string | undefined;
    modelId?: string | undefined;
  },
) {
  const opId = createIdempotencyKey("auto");
  const tz =
    input.timezone?.trim() ||
    (typeof Intl !== "undefined" ? Intl.DateTimeFormat().resolvedOptions().timeZone : "") ||
    "UTC";
  const body: Record<string, unknown> = {
    name: input.name.trim(),
    triggerKind: input.triggerKind,
    prompt: input.prompt,
    enabled: input.enabled ?? true,
    clientOperationId: opId,
  };
  if (input.triggerKind === "schedule" && input.schedule?.trim()) {
    body.schedule = {
      mode: "cron",
      expression: input.schedule.trim(),
      timezone: tz,
    };
  }
  if (input.repoFullName?.trim()) body.repoFullName = input.repoFullName.trim();
  if (input.modelId?.trim()) body.modelId = input.modelId.trim();
  return hopliteFetchJson<Record<string, unknown>>(
    auth,
    `/projects/${encodeURIComponent(projectId)}/automations`,
    { method: "POST", idempotencyKey: opId, body },
  );
}

export async function updateHopliteAutomation(
  auth: HopliteRequestAuth,
  projectId: string,
  automationId: string,
  patch: Record<string, unknown>,
) {
  return hopliteFetchJson<Record<string, unknown>>(
    auth,
    `/projects/${encodeURIComponent(projectId)}/automations/${encodeURIComponent(automationId)}`,
    { method: "PATCH", body: patch },
  );
}

export async function deleteHopliteAutomation(
  auth: HopliteRequestAuth,
  projectId: string,
  automationId: string,
) {
  return hopliteFetchJson<Record<string, unknown>>(
    auth,
    `/projects/${encodeURIComponent(projectId)}/automations/${encodeURIComponent(automationId)}`,
    { method: "DELETE" },
  );
}

export async function runHopliteAutomationNow(
  auth: HopliteRequestAuth,
  projectId: string,
  automationId: string,
) {
  return hopliteFetchJson<Record<string, unknown>>(
    auth,
    `/projects/${encodeURIComponent(projectId)}/automations/${encodeURIComponent(automationId)}/run`,
    { method: "POST", body: {} },
  );
}

export async function listHopliteAutomationExecutions(
  auth: HopliteRequestAuth,
  projectId: string,
  automationId: string,
) {
  const data = await hopliteFetchJson<unknown>(
    auth,
    `/projects/${encodeURIComponent(projectId)}/automations/${encodeURIComponent(automationId)}/executions`,
  );
  return extractArray<Record<string, unknown>>(data, "executions", "items");
}

// ---------------------------------------------------------------------------
// Durable SSE Event Stream (Events & Live UI contract)
// ---------------------------------------------------------------------------

export async function captureHopliteEventHead(
  auth: HopliteRequestAuth,
  filter: { projectId?: string | undefined; threadId?: string | undefined } = {},
): Promise<string | null> {
  const data = await hopliteFetchJson<Record<string, unknown>>(auth, "/events/head", {
    query: { projectId: filter.projectId, threadId: filter.threadId },
  });
  return typeof data.cursor === "string"
    ? data.cursor
    : typeof data.headCursor === "string"
      ? data.headCursor
      : null;
}

export function parseHopliteSseChunk(
  rawBlock: string,
): { sseId?: string | undefined; sseEvent?: string | undefined; dataText: string } | null {
  const lines = rawBlock.split(/\r?\n/);
  let sseId: string | undefined;
  let sseEvent: string | undefined;
  const dataLines: string[] = [];
  for (const line of lines) {
    if (!line || line.startsWith(":")) continue;
    if (line.startsWith("id:")) sseId = line.slice(3).trim();
    else if (line.startsWith("event:")) sseEvent = line.slice(6).trim();
    else if (line.startsWith("data:")) dataLines.push(line.slice(5).trimStart());
  }
  if (dataLines.length === 0 && !sseId && !sseEvent) return null;
  return { sseId, sseEvent, dataText: dataLines.join("\n") };
}

export interface HopliteSseStreamOptions {
  auth: HopliteRequestAuth;
  projectId?: string | undefined;
  threadId?: string | undefined;
  initialCursor?: string | null | undefined;
  signal: AbortSignal;
  onEvent: (frame: HopliteEventFrame) => void;
  onCursor?: (cursor: string) => void;
  onCursorExpired?: () => void;
  onStatus?: (state: "connecting" | "live" | "reconnecting" | "error", detail?: string) => void;
}

export async function streamHopliteEvents(options: HopliteSseStreamOptions): Promise<void> {
  let cursor = options.initialCursor ?? null;
  const seenEventIds = new Set<string>();
  let retryDelayMs = 1500;

  while (!options.signal.aborted) {
    try {
      options.onStatus?.(cursor ? "reconnecting" : "connecting");
      const params = new URLSearchParams();
      if (options.projectId) params.set("projectId", options.projectId);
      if (options.threadId) params.set("threadId", options.threadId);
      const qs = params.toString();
      const url = resolveHopliteRestUrl(`/events/stream${qs ? `?${qs}` : ""}`);

      const headers: Record<string, string> = {
        Accept: "text/event-stream",
        ...buildHopliteAuthHeaders(options.auth),
      };
      if (cursor) {
        headers["Last-Event-ID"] = cursor;
      }

      const res = await fetch(url, { method: "GET", headers, signal: options.signal });

      if (res.status === 410) {
        cursor = null;
        options.onCursorExpired?.();
        await new Promise((r) => setTimeout(r, 1000));
        continue;
      }

      if (res.status === 429) {
        const ra = Number.parseInt(
          res.headers.get("retry-after") ?? res.headers.get("x-retry-after") ?? "5",
          10,
        );
        const waitMs = Math.max(2000, (Number.isFinite(ra) ? ra : 5) * 1000);
        options.onStatus?.("reconnecting", `Rate limited, retrying in ${Math.round(waitMs / 1000)}s`);
        await new Promise((r) => setTimeout(r, waitMs));
        continue;
      }

      if (!res.ok || !res.body) {
        options.onStatus?.("error", `SSE HTTP ${res.status}`);
        if (res.status === 401 || res.status === 403) return;
        await new Promise((r) => setTimeout(r, retryDelayMs));
        retryDelayMs = Math.min(15_000, retryDelayMs * 2);
        continue;
      }

      retryDelayMs = 1500;
      options.onStatus?.("live");

      const reader = res.body.getReader();
      const decoder = new TextDecoder("utf-8");
      let buffer = "";

      while (!options.signal.aborted) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });

        let splitIdx: number;
        while ((splitIdx = buffer.search(/\r?\n\r?\n/)) !== -1) {
          const rawBlock = buffer.slice(0, splitIdx);
          const matchLen = buffer.slice(splitIdx).startsWith("\r\n\r\n") ? 4 : 2;
          buffer = buffer.slice(splitIdx + matchLen);

          const parsed = parseHopliteSseChunk(rawBlock);
          if (!parsed) continue;

          let jsonObj: Record<string, unknown> | null = null;
          if (parsed.dataText) {
            try {
              const maybe = JSON.parse(parsed.dataText);
              if (maybe && typeof maybe === "object") jsonObj = maybe as Record<string, unknown>;
            } catch {
              // ignore non-JSON comments/keepalives
            }
          }

          const eventType =
            (typeof jsonObj?.type === "string" ? jsonObj.type : undefined) ??
            parsed.sseEvent ??
            "message";

          const isDraftFrame =
            eventType.startsWith("draft.") ||
            eventType === "draft" ||
            (jsonObj !== null && typeof jsonObj.revision === "number" && typeof jsonObj.messageId === "string");

          const isHeartbeat = eventType === "heartbeat" || eventType === "ping";

          // Advance durable replay cursor from durable + heartbeat frames ONLY (never draft frames)
          if (!isDraftFrame) {
            const nextCursor =
              parsed.sseId ?? (typeof jsonObj?.cursor === "string" ? jsonObj.cursor : undefined);
            if (nextCursor) {
              cursor = nextCursor;
              options.onCursor?.(nextCursor);
            }
          }

          if (isHeartbeat) {
            options.onEvent({ type: "heartbeat", cursor: cursor ?? undefined, isHeartbeat: true });
            continue;
          }

          if (isDraftFrame && jsonObj) {
            const msgId =
              typeof jsonObj.messageId === "string"
                ? jsonObj.messageId
                : typeof jsonObj.id === "string"
                  ? jsonObj.id
                  : "";
            if (msgId) {
              options.onEvent({
                type: eventType,
                threadId: typeof jsonObj.threadId === "string" ? jsonObj.threadId : options.threadId,
                draft: {
                  messageId: msgId,
                  revision: typeof jsonObj.revision === "number" ? jsonObj.revision : 0,
                  text:
                    typeof jsonObj.text === "string"
                      ? jsonObj.text
                      : typeof jsonObj.content === "string"
                        ? jsonObj.content
                        : undefined,
                  role: typeof jsonObj.role === "string" ? jsonObj.role : "assistant",
                  removed: eventType === "draft.removed",
                },
              });
            }
            continue;
          }

          const eventId = typeof jsonObj?.id === "string" ? jsonObj.id : undefined;
          if (eventId) {
            if (seenEventIds.has(eventId)) continue;
            seenEventIds.add(eventId);
            if (seenEventIds.size > 2000) {
              const first = seenEventIds.values().next().value;
              if (first) seenEventIds.delete(first);
            }
          }

          options.onEvent({
            id: eventId,
            type: eventType,
            orgId: typeof jsonObj?.orgId === "string" ? jsonObj.orgId : undefined,
            projectId: typeof jsonObj?.projectId === "string" ? jsonObj.projectId : undefined,
            threadId: typeof jsonObj?.threadId === "string" ? jsonObj.threadId : undefined,
            runId: typeof jsonObj?.runId === "string" ? jsonObj.runId : undefined,
            sequence:
              typeof jsonObj?.sequence === "string" || typeof jsonObj?.sequence === "number"
                ? jsonObj.sequence
                : undefined,
            occurredAt: typeof jsonObj?.occurredAt === "string" ? jsonObj.occurredAt : undefined,
            cursor: typeof jsonObj?.cursor === "string" ? jsonObj.cursor : parsed.sseId,
            data:
              jsonObj?.data && typeof jsonObj.data === "object"
                ? (jsonObj.data as Record<string, unknown>)
                : undefined,
          });
        }
      }
    } catch (err) {
      if (options.signal.aborted) return;
      options.onStatus?.("reconnecting", err instanceof Error ? err.message : String(err));
      await new Promise((r) => setTimeout(r, retryDelayMs));
      retryDelayMs = Math.min(15_000, retryDelayMs * 2);
    }
  }
}

// ---------------------------------------------------------------------------
// Scoped Streamable HTTP ACP Client (for steer, queue, approvals, sandbox/exec)
// ---------------------------------------------------------------------------

export interface HopliteAcpCallbacks {
  onQueueUpdate?: (messages: HopliteQueuedMessage[]) => void;
  onPermissionRequest?: (req: HoplitePermissionRequest) => void;
  onPermissionCancelled?: (requestId: string | number) => void;
  onSessionUpdate?: (update: Record<string, unknown>) => void;
  onRunFailed?: (failure: HopliteRunFailure) => void;
}

export class HopliteAcpSessionClient {
  private readonly auth: HopliteRequestAuth;
  private readonly projectId: string;
  private connectionId: string | null = null;
  private sessionId: string | null = null;
  private nextRpcId = 1;
  private streamAbort: AbortController | null = null;
  private callbacks: HopliteAcpCallbacks = {};

  constructor(auth: HopliteRequestAuth, projectId: string) {
    this.auth = auth;
    this.projectId = projectId;
  }

  get currentProjectId(): string {
    return this.projectId;
  }

  get currentSessionId(): string | null {
    return this.sessionId;
  }

  setCallbacks(callbacks: HopliteAcpCallbacks): void {
    this.callbacks = callbacks;
  }

  private async rpc<T = Record<string, unknown>>(
    method: string,
    params?: Record<string, unknown>,
  ): Promise<T> {
    const id = this.nextRpcId++;
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
      Accept: "application/json, text/event-stream",
      ...buildHopliteAuthHeaders(this.auth),
    };
    if (this.connectionId) headers["Acp-Connection-Id"] = this.connectionId;
    if (this.sessionId) headers["Acp-Session-Id"] = this.sessionId;

    const res = await fetch(resolveHopliteAcpUrl(this.projectId), {
      method: "POST",
      headers,
      body: JSON.stringify({ jsonrpc: "2.0", id, method, ...(params ? { params } : {}) }),
    });

    const connId = res.headers.get("acp-connection-id");
    if (connId) this.connectionId = connId;

    const ct = res.headers.get("content-type") ?? "";
    if (!res.ok) {
      const text = await res.text().catch(() => "");
      throw new HopliteApiError(
        `ACP ${method} failed (${res.status}): ${text.slice(0, 200)}`,
        res.status,
      );
    }

    if (ct.includes("text/event-stream") && res.body) {
      return await this.consumeRpcSseResponse<T>(res.body, id);
    }

    const body = (await res.json()) as {
      result?: T;
      error?: { code?: number; message?: string; data?: { code?: string } };
    };
    if (body.error) {
      throw new HopliteApiError(
        body.error.message ?? `ACP ${method} error`,
        res.status,
        body.error.data?.code ?? String(body.error.code ?? ""),
        undefined,
        body.error,
      );
    }
    return (body.result ?? {}) as T;
  }

  private async consumeRpcSseResponse<T>(body: ReadableStream<Uint8Array>, expectedId: number): Promise<T> {
    const reader = body.getReader();
    const decoder = new TextDecoder("utf-8");
    let buf = "";
    let finalResult: T | undefined;
    let finalError: { code?: number; message?: string; data?: { code?: string } } | undefined;

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buf += decoder.decode(value, { stream: true });
      let splitIdx: number;
      while ((splitIdx = buf.search(/\r?\n\r?\n/)) !== -1) {
        const block = buf.slice(0, splitIdx);
        const sepLen = buf.slice(splitIdx).startsWith("\r\n\r\n") ? 4 : 2;
        buf = buf.slice(splitIdx + sepLen);
        const parsed = parseHopliteSseChunk(block);
        if (!parsed?.dataText) continue;
        try {
          const msg = JSON.parse(parsed.dataText) as Record<string, unknown>;
          if (msg.id === expectedId) {
            if (msg.error && typeof msg.error === "object") {
              finalError = msg.error as { code?: number; message?: string; data?: { code?: string } };
            } else {
              finalResult = (msg.result ?? {}) as T;
            }
          } else {
            this.dispatchServerMessage(msg);
          }
        } catch {
          // ignore malformed frames
        }
      }
    }

    if (finalError) {
      throw new HopliteApiError(
        finalError.message ?? "ACP stream error",
        400,
        finalError.data?.code ?? String(finalError.code ?? ""),
        undefined,
        finalError,
      );
    }
    return (finalResult ?? {}) as T;
  }

  async initialize(): Promise<Record<string, unknown>> {
    if (this.connectionId) return { connectionId: this.connectionId };
    const init = await this.rpc<Record<string, unknown>>("initialize", {
      protocolVersion: 1,
      clientInfo: { name: "t3code-hoplite-dashboard", version: "1.0.0" },
      clientCapabilities: {},
    });
    await this.rpc("authenticate", { methodId: "hoplite-api-key" });
    return init;
  }

  async loadSession(threadId: string, replayLimit = 1): Promise<Record<string, unknown>> {
    await this.initialize();
    this.sessionId = threadId;
    const res = await this.rpc<Record<string, unknown>>("session/load", {
      sessionId: threadId,
      cwd: "/workspace",
      mcpServers: [],
      _meta: { hoplite: { replayLimit } },
    });
    this.startSessionStream(threadId);
    return res;
  }

  private startSessionStream(threadId: string): void {
    this.streamAbort?.abort();
    if (!this.connectionId) return;
    const abort = new AbortController();
    this.streamAbort = abort;

    void (async () => {
      try {
        const res = await fetch(resolveHopliteAcpUrl(this.projectId), {
          method: "GET",
          headers: {
            Accept: "text/event-stream",
            "Acp-Connection-Id": this.connectionId!,
            "Acp-Session-Id": threadId,
            ...buildHopliteAuthHeaders(this.auth),
          },
          signal: abort.signal,
        });
        if (!res.ok || !res.body) return;
        const reader = res.body.getReader();
        const decoder = new TextDecoder("utf-8");
        let buf = "";
        while (!abort.signal.aborted) {
          const { done, value } = await reader.read();
          if (done) break;
          buf += decoder.decode(value, { stream: true });
          let splitIdx: number;
          while ((splitIdx = buf.search(/\r?\n\r?\n/)) !== -1) {
            const block = buf.slice(0, splitIdx);
            const sepLen = buf.slice(splitIdx).startsWith("\r\n\r\n") ? 4 : 2;
            buf = buf.slice(splitIdx + sepLen);
            const parsed = parseHopliteSseChunk(block);
            if (!parsed?.dataText) continue;
            try {
              const msg = JSON.parse(parsed.dataText) as Record<string, unknown>;
              this.dispatchServerMessage(msg);
            } catch {
              // ignore
            }
          }
        }
      } catch {
        // stream ended or aborted
      }
    })();
  }

  private dispatchServerMessage(msg: Record<string, unknown>): void {
    const method = typeof msg.method === "string" ? msg.method : "";
    const params =
      msg.params && typeof msg.params === "object"
        ? (msg.params as Record<string, unknown>)
        : {};

    if (method === "_hoplite/queue_update" && Array.isArray(params.messages)) {
      this.callbacks.onQueueUpdate?.(params.messages as HopliteQueuedMessage[]);
      return;
    }

    if (method === "_hoplite/run_failed" && params.failure && typeof params.failure === "object") {
      this.callbacks.onRunFailed?.(params.failure as HopliteRunFailure);
      return;
    }

    if (method === "session/request_permission" && (typeof msg.id === "string" || typeof msg.id === "number")) {
      const tc =
        params.toolCall && typeof params.toolCall === "object"
          ? (params.toolCall as Record<string, unknown>)
          : {};
      const options = Array.isArray(params.options)
        ? (params.options as Array<{ optionId: string; name: string; kind?: string }>)
        : [];
      this.callbacks.onPermissionRequest?.({
        requestId: msg.id,
        sessionId: typeof params.sessionId === "string" ? params.sessionId : this.sessionId ?? "",
        title: typeof tc.title === "string" ? tc.title : "Permission requested",
        toolCallId: typeof tc.toolCallId === "string" ? tc.toolCallId : undefined,
        options,
      });
      return;
    }

    if (method === "$/cancel_request" && (typeof params.id === "string" || typeof params.id === "number")) {
      this.callbacks.onPermissionCancelled?.(params.id);
      return;
    }

    if (method === "session/update" && params.update && typeof params.update === "object") {
      this.callbacks.onSessionUpdate?.(params.update as Record<string, unknown>);
    }
  }

  async respondPermission(requestId: string | number, optionId: string): Promise<void> {
    if (!this.connectionId) return;
    await fetch(resolveHopliteAcpUrl(this.projectId), {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Acp-Connection-Id": this.connectionId,
        ...(this.sessionId ? { "Acp-Session-Id": this.sessionId } : {}),
        ...buildHopliteAuthHeaders(this.auth),
      },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: requestId,
        result: { outcome: { outcome: "selected", optionId } },
      }),
    });
  }

  async sendDeliveryPrompt(
    threadId: string,
    text: string,
    delivery: HopliteDeliveryMode,
  ): Promise<Record<string, unknown>> {
    await this.initialize();
    this.sessionId = threadId;
    return this.rpc("session/prompt", {
      sessionId: threadId,
      prompt: [{ type: "text", text }],
      _meta: { hoplite: { delivery, clientMessageId: createIdempotencyKey("acp") } },
    });
  }

  async listQueue(threadId: string): Promise<HopliteQueuedMessage[]> {
    await this.initialize();
    const res = await this.rpc<{ messages?: HopliteQueuedMessage[] }>("_hoplite/queue/list", {
      sessionId: threadId,
    });
    return Array.isArray(res.messages) ? res.messages : [];
  }

  async updateQueuedMessage(threadId: string, messageId: string, text: string) {
    await this.initialize();
    return this.rpc("_hoplite/queue/update", { sessionId: threadId, messageId, text });
  }

  async deleteQueuedMessage(threadId: string, messageId: string) {
    await this.initialize();
    return this.rpc("_hoplite/queue/delete", { sessionId: threadId, messageId });
  }

  async runQueueNow(threadId: string) {
    await this.initialize();
    return this.rpc("_hoplite/queue/run_now", { sessionId: threadId });
  }

  async getToolDetail(threadId: string, toolCallId: string) {
    await this.initialize();
    return this.rpc<Record<string, unknown>>("_hoplite/tool/detail", {
      sessionId: threadId,
      toolCallId,
    });
  }

  async listSkills(threadId?: string) {
    await this.initialize();
    const res = await this.rpc<{
      skills?: Array<{ name: string; description?: string; source?: string; path?: string }>;
    }>("_hoplite/skills/list", threadId ? { sessionId: threadId } : {});
    return Array.isArray(res.skills) ? res.skills : [];
  }

  async setConfigOption(threadId: string, configId: "model" | "reasoning" | "speed", value: string) {
    await this.initialize();
    return this.rpc<{
      configOptions?: unknown[];
      _meta?: { hoplite?: { compactsContext?: boolean; modelChange?: { from: string; to: string } } };
    }>("session/set_config_option", { sessionId: threadId, configId, value });
  }

  async renameSession(threadId: string, title: string, expectedTitleVersion?: number) {
    await this.initialize();
    return this.rpc<{ title: string; titleVersion?: number }>("_hoplite/session/rename", {
      sessionId: threadId,
      title,
      ...(expectedTitleVersion !== undefined ? { expectedTitleVersion } : {}),
    });
  }

  async archiveThread(threadId: string, archived = true, prDisposition?: string) {
    await this.initialize();
    return this.rpc<Record<string, unknown>>("_hoplite/thread/archive", {
      sessionId: threadId,
      archived,
      ...(prDisposition ? { prDisposition } : {}),
    });
  }

  async deleteThread(threadId: string, prDisposition?: string) {
    await this.initialize();
    return this.rpc<Record<string, unknown>>("_hoplite/thread/delete", {
      sessionId: threadId,
      ...(prDisposition ? { prDisposition } : {}),
    });
  }

  async rateFeedback(
    threadId: string,
    sentiment: "positive" | "negative",
    messageId?: string,
    comment?: string,
  ) {
    await this.initialize();
    return this.rpc<Record<string, unknown>>("_hoplite/feedback/rating", {
      sessionId: threadId,
      sentiment,
      ...(messageId ? { messageId } : {}),
      ...(comment ? { comment } : {}),
    });
  }

  async sandboxExec(
    threadId: string,
    command: string,
    cwd?: string,
    timeoutSeconds = 120,
  ): Promise<HopliteSandboxExecResult> {
    await this.initialize();
    return this.rpc<HopliteSandboxExecResult>("_hoplite/sandbox/exec", {
      sessionId: threadId,
      command,
      ...(cwd ? { cwd } : {}),
      timeoutSeconds,
    });
  }

  async close(): Promise<void> {
    this.streamAbort?.abort();
    this.streamAbort = null;
    if (!this.connectionId) return;
    const cid = this.connectionId;
    this.connectionId = null;
    this.sessionId = null;
    try {
      await fetch(resolveHopliteAcpUrl(this.projectId), {
        method: "DELETE",
        headers: {
          "Acp-Connection-Id": cid,
          ...buildHopliteAuthHeaders(this.auth),
        },
      });
    } catch {
      // best-effort teardown
    }
  }
}

// ---------------------------------------------------------------------------
// ttyd Directional Binary Framing Helpers (for GhosttyTerminalSurface)
// ---------------------------------------------------------------------------

const textEncoder = new TextEncoder();

/** Initial unprefixed JSON frame expected by ttyd upon WebSocket open. */
export function encodeTtydHandshake(
  columns: number,
  rows: number,
  authToken = "",
): Uint8Array<ArrayBuffer> {
  const encoded = textEncoder.encode(
    JSON.stringify({ AuthToken: authToken, columns: Math.max(1, columns), rows: Math.max(1, rows) }),
  );
  const out = new Uint8Array(new ArrayBuffer(encoded.byteLength));
  out.set(encoded);
  return out;
}

/** Client -> Server input frame: byte '0' (0x30) + UTF-8 payload. */
export function encodeTtydInput(data: string): Uint8Array<ArrayBuffer> {
  const payload = textEncoder.encode(data);
  const frame = new Uint8Array(new ArrayBuffer(1 + payload.length));
  frame[0] = 0x30; // '0'
  frame.set(payload, 1);
  return frame;
}

/** Client -> Server raw binary input frame (one UTF-16 code unit per byte, from Ghostty onBinary). */
export function encodeTtydBinaryInput(binaryString: string): Uint8Array<ArrayBuffer> {
  const frame = new Uint8Array(new ArrayBuffer(1 + binaryString.length));
  frame[0] = 0x30; // '0'
  for (let i = 0; i < binaryString.length; i += 1) {
    frame[i + 1] = binaryString.charCodeAt(i) & 0xff;
  }
  return frame;
}

/** Client -> Server resize frame: byte '1' (0x31) + JSON {"columns":c,"rows":r}. */
export function encodeTtydResize(columns: number, rows: number): Uint8Array<ArrayBuffer> {
  const payload = textEncoder.encode(
    JSON.stringify({ columns: Math.max(1, columns), rows: Math.max(1, rows) }),
  );
  const frame = new Uint8Array(new ArrayBuffer(1 + payload.length));
  frame[0] = 0x31; // '1'
  frame.set(payload, 1);
  return frame;
}

export type DecodedTtydServerFrame =
  | { kind: "output"; text: string }
  | { kind: "title"; title: string }
  | { kind: "preferences"; raw: string }
  | { kind: "unknown"; opcode: number };

/**
 * Server -> Client frame decoder:
 *   '0' (0x30) = terminal output (decoded via caller's streaming UTF-8 TextDecoder)
 *   '1' (0x31) = window title update
 *   '2' (0x32) = preferences JSON
 */
export function decodeTtydServerFrame(
  raw: Uint8Array,
  outputDecoder: TextDecoder,
): DecodedTtydServerFrame {
  if (raw.length === 0) return { kind: "unknown", opcode: -1 };
  const opcode = raw[0]!;
  const body = raw.subarray(1);
  if (opcode === 0x30) {
    return { kind: "output", text: outputDecoder.decode(body, { stream: true }) };
  }
  if (opcode === 0x31) {
    return { kind: "title", title: new TextDecoder("utf-8").decode(body) };
  }
  if (opcode === 0x32) {
    return { kind: "preferences", raw: new TextDecoder("utf-8").decode(body) };
  }
  return { kind: "unknown", opcode };
}

// ---------------------------------------------------------------------------
// T3 Code ACP Cross-Linking (Authoritative Native Thread ID Match)
// ---------------------------------------------------------------------------

export interface HopliteT3AcpCandidate {
  key: string;
  id: string;
  environmentId: string;
  title: string;
  projectName: string;
  groupName?: string | null | undefined;
  providerInstanceId?: string | null | undefined;
  activeProviderThreadId?: string | null | undefined;
  /** Optional authoritative nativeId from loaded thread projection (`nativeThreadRef.nativeId`). */
  nativeThreadId?: string | null | undefined;
}

export interface HopliteToT3AcpLink {
  t3ThreadKey: string;
  t3ThreadId: string;
  t3EnvironmentId: string;
  label: string;
  title: string;
}

/**
 * Extracts the raw ACP `nativeThreadId` from T3 Code's derived `ProviderThreadId` format:
 * `provider-thread:provider:<driver>:provider-instance:<instanceId>:native-thread:<encodedNativeId>`
 * (see `packages/provider-core/src/server/IdAllocator.ts:240-256`).
 */
export function extractNativeThreadIdFromProviderThreadId(
  providerThreadId: string | null | undefined,
): string | null {
  if (!providerThreadId) return null;
  const marker = ":native-thread:";
  const idx = providerThreadId.lastIndexOf(marker);
  if (idx === -1) return null;
  const encoded = providerThreadId.slice(idx + marker.length);
  if (!encoded || encoded.includes(":")) return null;
  try {
    return decodeURIComponent(encoded);
  } catch {
    return encoded;
  }
}

export function buildHopliteToT3AcpLinkMap(
  t3Threads: ReadonlyArray<HopliteT3AcpCandidate>,
): Map<string, HopliteToT3AcpLink> {
  const map = new Map<string, HopliteToT3AcpLink>();
  for (const t of t3Threads) {
    const pid = (t.providerInstanceId ?? "").toLowerCase();
    if (!pid.includes("hoplite")) continue;
    const nativeId =
      t.nativeThreadId?.trim() ||
      extractNativeThreadIdFromProviderThreadId(t.activeProviderThreadId);
    if (!nativeId) continue;
    map.set(nativeId, {
      t3ThreadKey: t.key,
      t3ThreadId: t.id,
      t3EnvironmentId: t.environmentId,
      label: t.groupName ? `T3 · ${t.groupName}` : `T3 · ${t.projectName}`,
      title: t.title,
    });
  }
  return map;
}

// ---------------------------------------------------------------------------
// Formatting Helpers
// ---------------------------------------------------------------------------

export function formatHopliteRelativeTime(iso: string | null | undefined): string {
  if (!iso) return "";
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return "";
  const diffSec = Math.max(0, Math.round((Date.now() - ms) / 1000));
  if (diffSec < 60) return `${diffSec}s`;
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h`;
  return `${Math.floor(diffSec / 86400)}d`;
}

export function formatMicrosUsd(micros: number | null | undefined): string {
  if (micros == null || !Number.isFinite(micros)) return "—";
  const usd = micros / 1_000_000;
  return `$${usd < 0.01 && usd > 0 ? usd.toFixed(4) : usd.toFixed(2)}`;
}

export function extractMessageText(msg: HopliteMessage): string {
  if (typeof msg.text === "string" && msg.text.length > 0) return msg.text;
  if (typeof msg.content === "string") return msg.content;
  if (Array.isArray(msg.content)) {
    return msg.content
      .map((part) => {
        if (typeof part === "string") return part;
        if (part && typeof part === "object" && "text" in part && typeof (part as { text?: unknown }).text === "string") {
          return (part as { text: string }).text;
        }
        return "";
      })
      .filter(Boolean)
      .join("\n");
  }
  return "";
}
