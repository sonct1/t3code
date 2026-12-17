/**
 * Amp External API v2 client, local credential storage, thread hierarchy builder,
 * and defensive message/block normalizer for the T3 Code Custom Frontend.
 *
 * OpenAPI reference: https://ampcode.com/api/v2/openapi.json
 *
 * Security note: Credentials are persisted exclusively in a dedicated device-local
 * localStorage key (never inside `useCustomWorkspaceStore`, which syncs via `:3774`).
 */

export const AMP_DEFAULT_BASE_URL = "https://ampcode.com";
export const AMP_LOCAL_CONFIG_STORAGE_KEY = "t3code:amp-external-api:v1";

export type AmpAgentStateKind = "working" | "idle" | "awaiting_approval" | "error";

export type AmpThreadVisibility =
  | "private"
  | "group_shared"
  | "workspace_shared"
  | "public_unlisted";

export type AmpReasoningEffort =
  | "none"
  | "minimal"
  | "low"
  | "medium"
  | "high"
  | "xhigh"
  | "max";

export type AmpSpeed = "standard" | "fast" | "plaid";

export interface AmpLocalConfig {
  token: string;
  baseUrl: string;
  autoPoll: boolean;
  pollWorkingSec: number;
  pollIdleSec: number;
}

export const DEFAULT_AMP_LOCAL_CONFIG: AmpLocalConfig = {
  token: "",
  baseUrl: AMP_DEFAULT_BASE_URL,
  autoPoll: true,
  pollWorkingSec: 4,
  pollIdleSec: 30,
};

export interface AmpActorIdentity {
  type: "user" | "m2m";
  id: string;
  scopes: string[];
}

export interface AmpActorResponse {
  actor: AmpActorIdentity;
}

export interface AmpRepository {
  url: string;
  dir?: string;
}

export interface AmpThreadAgentState {
  state: AmpAgentStateKind;
  updatedAt: string;
}

export interface AmpThreadStats {
  messageCount?: number;
  userMessageCount?: number;
  lastUserMessageAt?: string;
}

export interface AmpThread {
  id: string;
  title?: string;
  createdAt?: string;
  updatedAt?: string;
  firstSyncedAt?: string;
  creatorUserID?: string;
  projectID?: string;
  archived?: boolean;
  agentState?: AmpThreadAgentState;
  stats?: AmpThreadStats;
  pinned?: boolean;
  unread?: boolean;
  lastReadAt?: string;
  hostname?: string;
  mainThreadID?: string;
  parentThreadID?: string;
  repositories?: AmpRepository[];
  labels?: string[];
  /** OpenAPI v2 returns embedded `v2.Thread[]` objects; tolerate string IDs too. */
  subThreads?: Array<AmpThread | string>;
}

export interface AmpListThreadsResponse {
  threads: AmpThread[];
  nextCursor?: string;
}

export interface AmpRawMessage {
  messageID?: string;
  messageVersion?: number;
  createdAt?: string;
  authorUserID?: string;
  role?: string;
  content?: unknown;
  [key: string]: unknown;
}

export interface AmpThreadMessagesResponse {
  messages: AmpRawMessage[];
  nextCursor?: string;
}

export interface AmpAttachmentRef {
  url: string;
  filename?: string;
}

export interface AmpCreateThreadInput {
  message: string;
  project?: string | undefined;
  title?: string | undefined;
  model?: string | undefined;
  agentMode?: string | undefined;
  reasoningEffort?: AmpReasoningEffort | undefined;
  speed?: AmpSpeed | undefined;
  visibility?: AmpThreadVisibility | undefined;
  labels?: string[] | undefined;
  spaceID?: string | undefined;
  orbProvider?: string | undefined;
  orbSize?: string | undefined;
  attachments?: AmpAttachmentRef[] | undefined;
}

export interface AmpCreateThreadResponse {
  thread: {
    id: string;
    url: string;
    model?: string;
    agentMode?: string;
  };
}

export interface AmpPostMessageInput {
  message: string;
  steer?: boolean | undefined;
  messageID?: string | undefined;
  attachments?: AmpAttachmentRef[] | undefined;
}

export interface AmpPostMessageResponse {
  thread: {
    id: string;
    url: string;
  };
  messageID: string;
}

export interface AmpThreadUsageResponse {
  threadID: string;
  usage?: number;
  orbUsage?: number;
  toolUsage?: number;
  estimatedProviderCostAtListPriceUSD?: number;
  [key: string]: unknown;
}

export class AmpApiError extends Error {
  readonly status: number;
  readonly code?: string | undefined;
  readonly details?: unknown;

  constructor(message: string, status: number, code?: string, details?: unknown) {
    super(message);
    this.name = "AmpApiError";
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export function normalizeAmpBaseUrl(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return AMP_DEFAULT_BASE_URL;
  let candidate = trimmed;
  if (!/^https?:\/\//i.test(candidate)) {
    candidate = `https://${candidate}`;
  }
  candidate = candidate.replace(/\/+$/, "");
  candidate = candidate.replace(/\/api\/v2$/i, "");
  return candidate || AMP_DEFAULT_BASE_URL;
}

export function ampApiUrl(baseUrl: string, path: string): string {
  const cleanBase = normalizeAmpBaseUrl(baseUrl);
  const cleanPath = path.startsWith("/") ? path : `/${path}`;
  return `${cleanBase}/api/v2${cleanPath}`;
}

/**
 * Resolves the local `:3774` CORS proxy prefix when running inside T3 Code Desktop
 * or the `:3774` Tailscale mobile PWA. Amp's API currently omits
 * `Access-Control-Allow-Origin` on GET/POST responses (sending it only on OPTIONS),
 * so routing through `:3774/api/amp-proxy/*` avoids browser CORS blocks cleanly.
 */
export function resolveAmpProxyPrefix(): string | null {
  if (typeof window === "undefined") return null;
  if (window.location.port === "3774") {
    return "/api/amp-proxy";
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
    return "http://127.0.0.1:3774/api/amp-proxy";
  }
  return null;
}

export function ampThreadWebUrl(baseUrl: string, threadId: string): string {
  const cleanBase = normalizeAmpBaseUrl(baseUrl);
  return `${cleanBase}/threads/${encodeURIComponent(threadId)}`;
}

/**
 * Extracts an Amp thread ID (`T-...`) from either a bare ID or a full Amp URL.
 */
export function extractAmpThreadId(input: string): string | null {
  const trimmed = input.trim();
  if (!trimmed) return null;
  const urlMatch = trimmed.match(/\/threads\/(T-[A-Za-z0-9_-]+)/i);
  if (urlMatch?.[1]) return urlMatch[1];
  const bareMatch = trimmed.match(/^(T-[A-Za-z0-9_-]+)$/i);
  if (bareMatch?.[1]) return bareMatch[1];
  return null;
}

export function loadAmpLocalConfig(): AmpLocalConfig {
  try {
    if (typeof window === "undefined" || !window.localStorage) {
      return { ...DEFAULT_AMP_LOCAL_CONFIG };
    }
    const raw = window.localStorage.getItem(AMP_LOCAL_CONFIG_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_AMP_LOCAL_CONFIG };
    const parsed = JSON.parse(raw) as Partial<AmpLocalConfig>;
    return {
      token: typeof parsed.token === "string" ? parsed.token : "",
      baseUrl: normalizeAmpBaseUrl(typeof parsed.baseUrl === "string" ? parsed.baseUrl : ""),
      autoPoll: typeof parsed.autoPoll === "boolean" ? parsed.autoPoll : true,
      pollWorkingSec:
        typeof parsed.pollWorkingSec === "number" && parsed.pollWorkingSec >= 2
          ? Math.min(60, Math.round(parsed.pollWorkingSec))
          : DEFAULT_AMP_LOCAL_CONFIG.pollWorkingSec,
      pollIdleSec:
        typeof parsed.pollIdleSec === "number" && parsed.pollIdleSec >= 5
          ? Math.min(300, Math.round(parsed.pollIdleSec))
          : DEFAULT_AMP_LOCAL_CONFIG.pollIdleSec,
    };
  } catch {
    return { ...DEFAULT_AMP_LOCAL_CONFIG };
  }
}

export function saveAmpLocalConfig(config: AmpLocalConfig): AmpLocalConfig {
  const normalized: AmpLocalConfig = {
    token: config.token.trim(),
    baseUrl: normalizeAmpBaseUrl(config.baseUrl),
    autoPoll: config.autoPoll,
    pollWorkingSec: Math.max(2, Math.min(60, Math.round(config.pollWorkingSec || 4))),
    pollIdleSec: Math.max(5, Math.min(300, Math.round(config.pollIdleSec || 30))),
  };
  try {
    if (typeof window !== "undefined" && window.localStorage) {
      window.localStorage.setItem(AMP_LOCAL_CONFIG_STORAGE_KEY, JSON.stringify(normalized));
    }
  } catch {
    // Ignore storage quota errors
  }
  return normalized;
}

export function clearAmpLocalToken(): AmpLocalConfig {
  const current = loadAmpLocalConfig();
  return saveAmpLocalConfig({ ...current, token: "" });
}

/**
 * Scope matcher that honors deprecated Amp scope aliases documented in the v2 OpenAPI spec.
 */
const DEPRECATED_SCOPE_ALIASES: Record<string, string[]> = {
  "amp.api:threads.meta:read": [
    "amp.api:threads:read",
    "amp.api:threads:view",
    "amp.api:workspace.threads.meta:view",
  ],
  "amp.api:threads.contents:read": [
    "amp.api:threads:read",
    "amp.api:threads:view",
    "amp.api:workspace.threads.contents:view",
  ],
  "amp.api:threads:write": ["amp.api:threads:create"],
  "amp.api:threads:delete": ["amp.api:workspace.threads:manage"],
  "amp.api:projects:read": ["amp.api:workspace.projects:view"],
};

export function hasAmpScope(scopes: readonly string[] | undefined, required: string): boolean {
  if (!scopes || scopes.length === 0) return false;
  if (scopes.includes(required)) return true;
  const aliases = DEPRECATED_SCOPE_ALIASES[required] ?? [];
  return aliases.some((alias) => scopes.includes(alias));
}

export function getAmpCapabilities(actor: AmpActorIdentity | null) {
  const scopes = actor?.scopes ?? [];
  return {
    canReadMeta: hasAmpScope(scopes, "amp.api:threads.meta:read"),
    canReadContents: hasAmpScope(scopes, "amp.api:threads.contents:read"),
    canWriteThreads: actor?.type !== "m2m" && hasAmpScope(scopes, "amp.api:threads:write"),
    canReadUsage: actor?.type === "m2m",
    isM2M: actor?.type === "m2m",
  };
}

async function ampFetchJson<T>(
  config: Pick<AmpLocalConfig, "token" | "baseUrl">,
  path: string,
  init: RequestInit = {},
): Promise<T> {
  const token = config.token.trim();
  if (!token) {
    throw new AmpApiError("Amp access token is not configured.", 401, "missing_token");
  }

  const headers = new Headers(init.headers);
  headers.set("Authorization", `Bearer ${token}`);
  if (init.body !== undefined && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  const cleanBase = normalizeAmpBaseUrl(config.baseUrl);
  const cleanPath = path.startsWith("/") ? path : `/${path}`;
  const proxyPrefix = resolveAmpProxyPrefix();

  let res: Response;
  if (proxyPrefix) {
    const proxyHeaders = new Headers(headers);
    proxyHeaders.set("X-Amp-Base-Url", cleanBase);
    try {
      res = await fetch(`${proxyPrefix}${cleanPath}`, {
        ...init,
        headers: proxyHeaders,
      });
    } catch {
      // Fall back to direct request if :3774 proxy is not running on this machine
      try {
        res = await fetch(ampApiUrl(cleanBase, cleanPath), {
          ...init,
          headers,
        });
      } catch (directErr) {
        const msg = directErr instanceof Error ? directErr.message : String(directErr);
        throw new AmpApiError(
          `Network/CORS error reaching ${cleanBase} (and local :3774 proxy unavailable): ${msg}`,
          0,
          "network_error",
        );
      }
    }
  } else {
    try {
      res = await fetch(ampApiUrl(cleanBase, cleanPath), {
        ...init,
        headers,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      throw new AmpApiError(
        `Network error reaching ${cleanBase}: ${msg}`,
        0,
        "network_error",
      );
    }
  }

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
    let errMsg = `Amp API error (${res.status})`;
    let errCode: string | undefined;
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
      }
      if (typeof nested.code === "string") {
        errCode = nested.code;
      }
    } else if (typeof parsed === "string" && parsed.trim()) {
      errMsg = parsed.trim().slice(0, 240);
    }

    if (res.status === 401 && !errMsg.toLowerCase().includes("token")) {
      errMsg = `${errMsg} — verify your Personal Access Token is active and not revoked.`;
    }
    throw new AmpApiError(errMsg, res.status, errCode, parsed);
  }

  return parsed as T;
}

export async function fetchAmpActor(
  config: Pick<AmpLocalConfig, "token" | "baseUrl">,
  signal?: AbortSignal,
): Promise<AmpActorIdentity> {
  const res = await ampFetchJson<AmpActorResponse>(config, "/actor", {
    method: "GET",
    signal: signal ?? null,
  });
  return res.actor;
}

export async function listAmpUserThreads(
  config: Pick<AmpLocalConfig, "token" | "baseUrl">,
  opts?: { limit?: number | undefined; cursor?: string | undefined; signal?: AbortSignal | undefined },
): Promise<AmpListThreadsResponse> {
  const params = new URLSearchParams();
  if (opts?.limit) params.set("limit", String(opts.limit));
  if (opts?.cursor) params.set("cursor", opts.cursor);
  const qs = params.toString();
  return ampFetchJson<AmpListThreadsResponse>(
    config,
    `/user/threads${qs ? `?${qs}` : ""}`,
    { method: "GET", signal: opts?.signal ?? null },
  );
}

export async function listAmpWorkspaceThreads(
  config: Pick<AmpLocalConfig, "token" | "baseUrl">,
  opts?: {
    limit?: number | undefined;
    cursor?: string | undefined;
    query?: string | undefined;
    orderBy?: "updatedAt" | "firstSyncedAt" | undefined;
    sort?: "asc" | "desc" | undefined;
    signal?: AbortSignal | undefined;
  },
): Promise<AmpListThreadsResponse> {
  const params = new URLSearchParams();
  if (opts?.limit) params.set("limit", String(opts.limit));
  if (opts?.cursor) params.set("cursor", opts.cursor);
  if (opts?.query) params.set("query", opts.query);
  if (opts?.orderBy) params.set("orderBy", opts.orderBy);
  if (opts?.sort) params.set("sort", opts.sort);
  const qs = params.toString();
  return ampFetchJson<AmpListThreadsResponse>(
    config,
    `/workspace/threads${qs ? `?${qs}` : ""}`,
    { method: "GET", signal: opts?.signal ?? null },
  );
}

export async function fetchAmpThreadMetadata(
  config: Pick<AmpLocalConfig, "token" | "baseUrl">,
  threadId: string,
  signal?: AbortSignal,
): Promise<AmpThread> {
  return ampFetchJson<AmpThread>(
    config,
    `/threads/${encodeURIComponent(threadId)}/metadata`,
    { method: "GET", signal: signal ?? null },
  );
}

export async function fetchAmpThreadMessages(
  config: Pick<AmpLocalConfig, "token" | "baseUrl">,
  threadId: string,
  opts?: { limit?: number | undefined; cursor?: string | undefined; signal?: AbortSignal | undefined },
): Promise<AmpThreadMessagesResponse> {
  const params = new URLSearchParams();
  if (opts?.limit) params.set("limit", String(opts.limit));
  if (opts?.cursor) params.set("cursor", opts.cursor);
  const qs = params.toString();
  return ampFetchJson<AmpThreadMessagesResponse>(
    config,
    `/threads/${encodeURIComponent(threadId)}/messages${qs ? `?${qs}` : ""}`,
    { method: "GET", signal: opts?.signal ?? null },
  );
}

export interface AmpMessageStreamProgress {
  messages: AmpRawMessage[];
  pagesLoaded: number;
  /** Cursor for the next unseen page, or undefined when the end of the thread is reached. */
  nextCursor: string | undefined;
  /** Cursor that started the most recently fetched page — enables 1-request tail refreshes. */
  lastPageStartCursor: string | undefined;
  done: boolean;
}

/**
 * Merges incoming message pages into an existing array, deduplicating by `messageID`
 * and updating in place when `messageVersion` advances.
 */
export function mergeAmpRawMessages(
  existing: readonly AmpRawMessage[],
  incoming: readonly AmpRawMessage[],
): AmpRawMessage[] {
  const result = [...existing];
  const indexById = new Map<string, number>();
  for (let i = 0; i < result.length; i++) {
    const id = result[i]?.messageID;
    if (typeof id === "string" && id) {
      indexById.set(id, i);
    }
  }
  for (const msg of incoming) {
    const id = typeof msg.messageID === "string" && msg.messageID ? msg.messageID : null;
    if (id) {
      const idx = indexById.get(id);
      if (idx !== undefined) {
        const prev = result[idx];
        const prevVer = typeof prev?.messageVersion === "number" ? prev.messageVersion : -1;
        const nextVer = typeof msg.messageVersion === "number" ? msg.messageVersion : 0;
        if (nextVer >= prevVer) {
          result[idx] = msg;
        }
        continue;
      }
      indexById.set(id, result.length);
    }
    result.push(msg);
  }
  return result;
}

/**
 * Progressively streams paginated Amp thread messages with NO artificial 15-page cap,
 * calling `onProgress` right after page 1 for instant first paint and supporting
 * tail-only resumption via `startCursor` + `initialMessages`.
 */
export async function streamAmpThreadMessages(
  config: Pick<AmpLocalConfig, "token" | "baseUrl">,
  threadId: string,
  opts?: {
    initialMessages?: readonly AmpRawMessage[] | undefined;
    startCursor?: string | undefined;
    pageSize?: number | undefined;
    maxPages?: number | undefined;
    signal?: AbortSignal | undefined;
    onProgress?: ((progress: AmpMessageStreamProgress) => void) | undefined;
  },
): Promise<AmpMessageStreamProgress> {
  const pageSize = Math.min(100, Math.max(1, opts?.pageSize ?? 100));
  const maxPages = opts?.maxPages ?? 250; // Up to 25,000 messages per sweep; resumable beyond that
  let all: AmpRawMessage[] = opts?.initialMessages ? [...opts.initialMessages] : [];
  let cursor = opts?.startCursor;
  let lastPageStartCursor = opts?.startCursor;
  let pagesLoaded = 0;
  let lastEmitMs = 0;

  while (pagesLoaded < maxPages) {
    lastPageStartCursor = cursor;
    const page = await fetchAmpThreadMessages(config, threadId, {
      limit: pageSize,
      cursor,
      signal: opts?.signal,
    });
    all = mergeAmpRawMessages(all, page.messages ?? []);
    pagesLoaded += 1;

    const done = !page.nextCursor;
    const now = Date.now();
    // Always flush immediately on page 1 or completion; throttle intermediate updates for 60fps UI
    if (opts?.onProgress && (pagesLoaded === 1 || done || now - lastEmitMs >= 280)) {
      lastEmitMs = now;
      opts.onProgress({
        messages: all,
        pagesLoaded,
        nextCursor: page.nextCursor,
        lastPageStartCursor,
        done,
      });
    }

    if (done) {
      return {
        messages: all,
        pagesLoaded,
        nextCursor: undefined,
        lastPageStartCursor,
        done: true,
      };
    }
    cursor = page.nextCursor;
  }

  const finalState: AmpMessageStreamProgress = {
    messages: all,
    pagesLoaded,
    nextCursor: cursor,
    lastPageStartCursor,
    done: false,
  };
  opts?.onProgress?.(finalState);
  return finalState;
}

export async function fetchAllAmpThreadMessages(
  config: Pick<AmpLocalConfig, "token" | "baseUrl">,
  threadId: string,
  opts?: { pageSize?: number | undefined; maxPages?: number | undefined; signal?: AbortSignal | undefined },
): Promise<{ messages: AmpRawMessage[]; truncated: boolean; nextCursor?: string | undefined }> {
  const res = await streamAmpThreadMessages(config, threadId, opts);
  return {
    messages: res.messages,
    truncated: !res.done,
    nextCursor: res.nextCursor,
  };
}

export async function createAmpThread(
  config: Pick<AmpLocalConfig, "token" | "baseUrl">,
  input: AmpCreateThreadInput,
): Promise<AmpCreateThreadResponse> {
  const payload: Record<string, unknown> = {
    message: input.message,
  };
  if (input.project?.trim()) payload.project = input.project.trim();
  if (input.title?.trim()) payload.title = input.title.trim();
  if (input.model?.trim()) payload.model = input.model.trim();
  if (input.agentMode?.trim()) payload.agentMode = input.agentMode.trim();
  if (input.reasoningEffort) payload.reasoningEffort = input.reasoningEffort;
  if (input.speed) payload.speed = input.speed;
  if (input.visibility) payload.visibility = input.visibility;
  if (input.labels && input.labels.length > 0) payload.labels = input.labels;
  if (input.spaceID?.trim()) payload.spaceID = input.spaceID.trim();
  if (input.orbProvider?.trim()) payload.orbProvider = input.orbProvider.trim();
  if (input.orbSize?.trim()) payload.orbSize = input.orbSize.trim();
  if (input.attachments && input.attachments.length > 0) payload.attachments = input.attachments;

  return ampFetchJson<AmpCreateThreadResponse>(config, "/threads", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function postAmpThreadMessage(
  config: Pick<AmpLocalConfig, "token" | "baseUrl">,
  threadId: string,
  input: AmpPostMessageInput,
): Promise<AmpPostMessageResponse> {
  const payload: Record<string, unknown> = {
    message: input.message,
  };
  if (input.steer) payload.steer = true;
  if (input.messageID) payload.messageID = input.messageID;
  if (input.attachments && input.attachments.length > 0) payload.attachments = input.attachments;

  return ampFetchJson<AmpPostMessageResponse>(
    config,
    `/threads/${encodeURIComponent(threadId)}/messages`,
    {
      method: "POST",
      body: JSON.stringify(payload),
    },
  );
}

export async function uploadAmpAttachment(
  config: Pick<AmpLocalConfig, "token" | "baseUrl">,
  file: File,
): Promise<AmpAttachmentRef> {
  const contentType = file.type || "application/octet-stream";
  const prepared = await ampFetchJson<{
    uploadURL?: string;
    uploadId?: string;
    attachmentID?: string;
    objectName?: string;
    [key: string]: unknown;
  }>(config, "/attachments/resumable", {
    method: "POST",
    body: JSON.stringify({
      action: "prepare",
      filename: file.name,
      contentType,
      size: file.size,
    }),
  });

  const uploadURL = prepared.uploadURL;
  if (!uploadURL) {
    throw new AmpApiError("Amp attachment prepare did not return an uploadURL.", 500);
  }

  // OpenAPI spec: PUT file to uploadURL with its Content-Type and NO Amp credentials.
  const putRes = await fetch(uploadURL, {
    method: "PUT",
    headers: { "Content-Type": contentType },
    body: file,
  });
  if (!putRes.ok) {
    throw new AmpApiError(`Attachment upload failed (${putRes.status}).`, putRes.status);
  }

  const generation =
    putRes.headers.get("x-goog-generation") ??
    putRes.headers.get("etag")?.replace(/"/g, "") ??
    "";

  const completePayload: Record<string, unknown> = {
    action: "complete",
    generation,
  };
  if (prepared.uploadId) completePayload.uploadId = prepared.uploadId;
  if (prepared.attachmentID) completePayload.attachmentID = prepared.attachmentID;
  if (prepared.objectName) completePayload.objectName = prepared.objectName;

  const completed = await ampFetchJson<{ url?: string; attachment?: { url?: string } }>(
    config,
    "/attachments/resumable",
    {
      method: "POST",
      body: JSON.stringify(completePayload),
    },
  );
  const finalUrl = completed.url ?? completed.attachment?.url;
  if (!finalUrl) {
    throw new AmpApiError("Amp attachment completion did not return a URL.", 500);
  }
  return { url: finalUrl, filename: file.name };
}

export async function fetchAmpThreadUsage(
  config: Pick<AmpLocalConfig, "token" | "baseUrl">,
  threadId: string,
  signal?: AbortSignal,
): Promise<AmpThreadUsageResponse> {
  return ampFetchJson<AmpThreadUsageResponse>(
    config,
    `/threads/${encodeURIComponent(threadId)}/usage`,
    { method: "GET", signal: signal ?? null },
  );
}

export type AmpSortMode =
  | "recent"
  | "user_msg"
  | "updated"
  | "created"
  | "messages"
  | "title";

export interface AmpThreadFilters {
  query: string;
  statuses: AmpAgentStateKind[];
  repos: string[];
  hosts: string[];
  labels: string[];
  t3GroupIds: string[];
  acpScope: "all" | "acp_only" | "external_only";
  timeWindow: "all" | "1h" | "6h" | "24h" | "7d" | "custom";
  timeDirection: "within" | "older";
  customHours: string;
  pinnedOnly: boolean;
  unreadOnly: boolean;
  hideOrphanSubThreads: boolean;
  pinnedFirst: boolean;
  sortBy: AmpSortMode;
}

export const DEFAULT_AMP_FILTERS: AmpThreadFilters = {
  query: "",
  statuses: [],
  repos: [],
  hosts: [],
  labels: [],
  t3GroupIds: [],
  acpScope: "all",
  timeWindow: "all",
  timeDirection: "within",
  customHours: "",
  pinnedOnly: false,
  unreadOnly: false,
  hideOrphanSubThreads: true,
  pinnedFirst: false,
  sortBy: "recent",
};

export interface AmpSavedLens {
  id: string;
  name: string;
  filters: AmpThreadFilters;
}

export const AMP_LENSES_STORAGE_KEY = "t3code:amp-saved-lenses:v1";

export function loadAmpSavedLenses(): AmpSavedLens[] {
  try {
    if (typeof window === "undefined" || !window.localStorage) return [];
    const raw = window.localStorage.getItem(AMP_LENSES_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((x): x is AmpSavedLens => Boolean(x && typeof x.id === "string" && typeof x.name === "string" && x.filters))
      .map((x) => ({
        id: x.id,
        name: x.name,
        filters: { ...DEFAULT_AMP_FILTERS, ...x.filters },
      }));
  } catch {
    return [];
  }
}

export function saveAmpSavedLenses(lenses: readonly AmpSavedLens[]): void {
  try {
    if (typeof window !== "undefined" && window.localStorage) {
      window.localStorage.setItem(AMP_LENSES_STORAGE_KEY, JSON.stringify(lenses));
    }
  } catch {
    // Ignore quota errors
  }
}

export function extractSubThreadIds(thread: AmpThread): string[] {
  if (!Array.isArray(thread.subThreads)) return [];
  const ids: string[] = [];
  for (const item of thread.subThreads) {
    if (typeof item === "string" && item) {
      ids.push(item);
    } else if (item && typeof item === "object" && typeof item.id === "string" && item.id) {
      ids.push(item.id);
    }
  }
  return ids;
}

function parseIsoMs(iso: string | undefined): number {
  if (!iso) return 0;
  const ms = Date.parse(iso);
  return Number.isFinite(ms) ? ms : 0;
}

/**
 * Resolves the most accurate recency timestamp for an Amp thread (ms since epoch),
 * preferring real conversation/agent activity over sync-only metadata.
 */
export function resolveAmpThreadActivityMs(thread: AmpThread): number {
  const updatedMs = parseIsoMs(thread.updatedAt);
  const lastUserMs = parseIsoMs(thread.stats?.lastUserMessageAt);
  const agentMs = parseIsoMs(thread.agentState?.updatedAt);
  const createdMs = parseIsoMs(thread.createdAt);
  const syncedMs = parseIsoMs(thread.firstSyncedAt);
  return Math.max(updatedMs, lastUserMs, agentMs, createdMs, syncedMs);
}

/**
 * Returns the ISO string to display as relative time for a thread under a given sort mode.
 */
export function resolveAmpThreadDisplayTimestamp(
  thread: AmpThread,
  sortBy: AmpSortMode = "recent",
): string | undefined {
  if (sortBy === "created") return thread.createdAt ?? thread.updatedAt;
  if (sortBy === "user_msg") {
    return thread.stats?.lastUserMessageAt ?? thread.updatedAt ?? thread.createdAt;
  }
  if (sortBy === "updated") return thread.updatedAt ?? thread.createdAt;
  const bestMs = resolveAmpThreadActivityMs(thread);
  if (bestMs <= 0) return thread.updatedAt ?? thread.createdAt;
  return new Date(bestMs).toISOString();
}

export function getAmpThreadSortValue(thread: AmpThread, sortBy: AmpSortMode): number {
  switch (sortBy) {
    case "user_msg":
      return (
        parseIsoMs(thread.stats?.lastUserMessageAt) ||
        parseIsoMs(thread.updatedAt) ||
        parseIsoMs(thread.createdAt)
      );
    case "updated":
      return parseIsoMs(thread.updatedAt) || parseIsoMs(thread.createdAt);
    case "created":
      return parseIsoMs(thread.createdAt) || parseIsoMs(thread.updatedAt);
    case "messages":
      return thread.stats?.messageCount ?? 0;
    case "recent":
    default:
      return resolveAmpThreadActivityMs(thread);
  }
}

export function compareAmpThreads(
  a: AmpThread,
  b: AmpThread,
  sortBy: AmpSortMode = "recent",
  pinnedFirst = false,
): number {
  if (pinnedFirst) {
    const aPin = Boolean(a.pinned);
    const bPin = Boolean(b.pinned);
    if (aPin !== bPin) return aPin ? -1 : 1;
  }
  if (sortBy === "title") {
    const aTitle = (a.title?.trim() || a.id).toLowerCase();
    const bTitle = (b.title?.trim() || b.id).toLowerCase();
    const cmp = aTitle.localeCompare(bTitle);
    if (cmp !== 0) return cmp;
  } else {
    const diff = getAmpThreadSortValue(b, sortBy) - getAmpThreadSortValue(a, sortBy);
    if (diff !== 0) return diff;
  }
  return resolveAmpThreadActivityMs(b) - resolveAmpThreadActivityMs(a);
}

/**
 * Deduplicates Amp threads by `id` (flattening embedded `subThreads` objects so
 * children inherit `parentThreadID` and never duplicate), sorted most-recent first.
 */
export function dedupeAmpThreads(threads: readonly AmpThread[]): AmpThread[] {
  const byId = new Map<string, AmpThread>();

  const upsert = (t: AmpThread, impliedParentId?: string) => {
    if (!t?.id) return;
    const normalized: AmpThread =
      impliedParentId && !t.parentThreadID && impliedParentId !== t.id
        ? { ...t, parentThreadID: impliedParentId }
        : t;
    const existing = byId.get(normalized.id);
    if (!existing) {
      byId.set(normalized.id, normalized);
    } else {
      const existingTs = resolveAmpThreadActivityMs(existing);
      const nextTs = resolveAmpThreadActivityMs(normalized);
      const merged: AmpThread =
        nextTs >= existingTs ? { ...existing, ...normalized } : { ...normalized, ...existing };
      const inheritedParent = existing.parentThreadID ?? normalized.parentThreadID;
      if (!merged.parentThreadID && inheritedParent) {
        merged.parentThreadID = inheritedParent;
      }
      const inheritedMain = existing.mainThreadID ?? normalized.mainThreadID;
      if (!merged.mainThreadID && inheritedMain) {
        merged.mainThreadID = inheritedMain;
      }
      byId.set(normalized.id, merged);
    }

    if (Array.isArray(t.subThreads)) {
      for (const sub of t.subThreads) {
        if (sub && typeof sub === "object" && typeof sub.id === "string" && sub.id !== t.id) {
          upsert(sub, t.id);
        }
      }
    }
  };

  for (const t of threads) {
    upsert(t);
  }

  return [...byId.values()].sort((a, b) => compareAmpThreads(a, b, "recent", false));
}

export interface AmpThreadTreeNode {
  thread: AmpThread;
  children: AmpThreadTreeNode[];
  /** True when this thread is a child/sub-thread of another thread. */
  isSubThread: boolean;
  /** Non-null if this node is a sub-thread whose parent is not present in the current list. */
  orphanParentId: string | null;
  /** Latest activity timestamp across this node and all its descendants. */
  effectiveActivityMs: number;
}

/**
 * Builds a clean parent -> child hierarchy using `parentThreadID`, `mainThreadID`,
 * AND reverse `parent.subThreads` references. Sorts both roots and nested children
 * cleanly by the requested sort mode (most recent first by default).
 */
export function buildAmpThreadTree(
  threads: readonly AmpThread[],
  opts?: {
    sortBy?: AmpSortMode | undefined;
    pinnedFirst?: boolean | undefined;
    hideOrphanSubThreads?: boolean | undefined;
  },
): { roots: AmpThreadTreeNode[]; orphanSubThreadCount: number } {
  const sortBy = opts?.sortBy ?? "recent";
  const pinnedFirst = opts?.pinnedFirst ?? false;
  const hideOrphanSubThreads = opts?.hideOrphanSubThreads ?? false;

  const deduped = dedupeAmpThreads(threads);
  const nodeById = new Map<string, AmpThreadTreeNode>();
  const reverseParentByChildId = new Map<string, string>();

  for (const thread of deduped) {
    nodeById.set(thread.id, {
      thread,
      children: [],
      isSubThread: false,
      orphanParentId: null,
      effectiveActivityMs: resolveAmpThreadActivityMs(thread),
    });
    for (const subId of extractSubThreadIds(thread)) {
      if (subId !== thread.id && !reverseParentByChildId.has(subId)) {
        reverseParentByChildId.set(subId, thread.id);
      }
    }
  }

  const resolveParentId = (t: AmpThread): string | null => {
    if (t.parentThreadID && t.parentThreadID !== t.id) return t.parentThreadID;
    if (t.mainThreadID && t.mainThreadID !== t.id) return t.mainThreadID;
    const rev = reverseParentByChildId.get(t.id);
    if (rev && rev !== t.id) return rev;
    return null;
  };

  const roots: AmpThreadTreeNode[] = [];
  let orphanSubThreadCount = 0;

  for (const thread of deduped) {
    const node = nodeById.get(thread.id)!;
    const parentId = resolveParentId(thread);

    if (parentId) {
      node.isSubThread = true;
      if (nodeById.has(parentId)) {
        // Cycle guard: ensure parentId is not a descendant of thread.id
        let ancestor: string | null = parentId;
        let hasCycle = false;
        const visited = new Set<string>([thread.id]);
        while (ancestor) {
          if (visited.has(ancestor)) {
            hasCycle = true;
            break;
          }
          visited.add(ancestor);
          const pThread: AmpThread | undefined = nodeById.get(ancestor)?.thread;
          ancestor = pThread ? resolveParentId(pThread) : null;
        }
        if (!hasCycle) {
          nodeById.get(parentId)!.children.push(node);
          continue;
        }
      } else {
        node.orphanParentId = parentId;
        orphanSubThreadCount += 1;
        if (hideOrphanSubThreads) {
          continue;
        }
      }
    }
    roots.push(node);
  }

  // Propagate effectiveActivityMs bottom-up & sort children + roots cleanly
  const computeAndSort = (nodes: AmpThreadTreeNode[]): void => {
    for (const n of nodes) {
      if (n.children.length > 0) {
        computeAndSort(n.children);
        let maxChildMs = n.effectiveActivityMs;
        for (const c of n.children) {
          if (c.effectiveActivityMs > maxChildMs) maxChildMs = c.effectiveActivityMs;
        }
        n.effectiveActivityMs = maxChildMs;
      }
    }
    nodes.sort((a, b) => {
      if (pinnedFirst) {
        const aPin = Boolean(a.thread.pinned);
        const bPin = Boolean(b.thread.pinned);
        if (aPin !== bPin) return aPin ? -1 : 1;
      }
      if (sortBy === "recent") {
        const diff = b.effectiveActivityMs - a.effectiveActivityMs;
        if (diff !== 0) return diff;
      }
      return compareAmpThreads(a.thread, b.thread, sortBy, false);
    });
  };

  computeAndSort(roots);

  return { roots, orphanSubThreadCount };
}

export function formatAmpRepoLabel(repo: AmpRepository): string {
  const cleanUrl = repo.url.replace(/\.git$/i, "").replace(/\/+$/, "");
  const match = cleanUrl.match(/([^/:]+\/[^/]+)$/);
  const base = match?.[1] ?? cleanUrl;
  return repo.dir ? `${base}/${repo.dir.replace(/^\/+/, "")}` : base;
}

export interface T3AcpThreadLinkCandidate {
  key: string;
  id: string;
  environmentId: string;
  title: string;
  projectName: string;
  providerInstanceId?: string | null | undefined;
  activeProviderThreadId?: string | null | undefined;
  groupId?: string | null | undefined;
  groupName?: string | null | undefined;
  groupColor?: string | null | undefined;
  updatedAtMs: number;
}

export interface AmpToT3AcpLink {
  t3ThreadKey: string;
  t3ThreadId: string;
  environmentId: string;
  projectName: string;
  groupId: string | null;
  groupName: string | null;
  groupColor: string | null;
  matchKind: "session_id" | "title_repo";
}

/**
 * Cross-links Amp External API threads to live T3 Code ACP threads running Amp,
 * matching first by exact `activeProviderThreadId === ampThread.id` and falling back
 * to normalized title + project/repo match for Amp ACP sessions whose provider thread
 * ID uses an internal wrapper.
 */
export function buildAmpToT3AcpLinkMap(
  ampThreads: readonly AmpThread[],
  t3Threads: readonly T3AcpThreadLinkCandidate[],
): Map<string, AmpToT3AcpLink> {
  const ampT3Threads = t3Threads.filter((t) =>
    (t.providerInstanceId ?? "").toLowerCase().includes("amp"),
  );
  const byProviderId = new Map<string, T3AcpThreadLinkCandidate>();
  const byNormalizedTitle = new Map<string, T3AcpThreadLinkCandidate[]>();

  for (const t of ampT3Threads) {
    if (t.activeProviderThreadId) {
      byProviderId.set(t.activeProviderThreadId, t);
      const extracted = extractAmpThreadId(t.activeProviderThreadId);
      if (extracted) byProviderId.set(extracted, t);
    }
    const norm = t.title.trim().toLowerCase();
    if (norm && norm !== "untitled thread") {
      const list = byNormalizedTitle.get(norm) ?? [];
      list.push(t);
      byNormalizedTitle.set(norm, list);
    }
  }

  const out = new Map<string, AmpToT3AcpLink>();
  for (const amp of ampThreads) {
    const exact = byProviderId.get(amp.id);
    if (exact) {
      out.set(amp.id, {
        t3ThreadKey: exact.key,
        t3ThreadId: exact.id,
        environmentId: exact.environmentId,
        projectName: exact.projectName,
        groupId: exact.groupId ?? null,
        groupName: exact.groupName ?? null,
        groupColor: exact.groupColor ?? null,
        matchKind: "session_id",
      });
      continue;
    }

    const normTitle = (amp.title ?? "").trim().toLowerCase();
    if (!normTitle) continue;
    const candidates = byNormalizedTitle.get(normTitle);
    if (!candidates || candidates.length === 0) continue;

    const repoStrings = (amp.repositories ?? []).map((r) => formatAmpRepoLabel(r).toLowerCase());
    const ampMs = resolveAmpThreadActivityMs(amp);

    const best =
      candidates.find((c) => {
        const proj = c.projectName.toLowerCase();
        return repoStrings.some((r) => r.includes(proj) || proj.includes(r.split("/").pop() ?? ""));
      }) ??
      candidates.find((c) => ampMs > 0 && Math.abs(c.updatedAtMs - ampMs) < 6 * 60 * 60 * 1000);

    if (best) {
      out.set(amp.id, {
        t3ThreadKey: best.key,
        t3ThreadId: best.id,
        environmentId: best.environmentId,
        projectName: best.projectName,
        groupId: best.groupId ?? null,
        groupName: best.groupName ?? null,
        groupColor: best.groupColor ?? null,
        matchKind: "title_repo",
      });
    }
  }

  return out;
}

export function formatAmpRelativeTime(iso: string | undefined, nowMs = Date.now()): string {
  if (!iso) return "";
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) return "";
  const diffSec = Math.max(0, Math.floor((nowMs - ts) / 1000));
  if (diffSec < 45) return "now";
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 30) return `${diffDay}d`;
  const diffMo = Math.floor(diffDay / 30);
  if (diffMo < 12) return `${diffMo}mo`;
  return `${Math.floor(diffMo / 12)}y`;
}

// ---------------------------------------------------------------------------
// Defensive Message & Block Normalizer
// ---------------------------------------------------------------------------

export interface NormalizedToolResult {
  toolUseId?: string | undefined;
  output: string;
  isError: boolean;
  status?: string | undefined;
  raw?: unknown;
}

export type NormalizedAmpBlock =
  | { kind: "text"; text: string }
  | { kind: "thinking"; text: string; redacted?: boolean | undefined }
  | {
      kind: "tool_use";
      id?: string | undefined;
      name: string;
      input: unknown;
      summary: string;
      pairedResult?: NormalizedToolResult | undefined;
    }
  | {
      kind: "tool_result";
      toolUseId?: string | undefined;
      output: string;
      isError: boolean;
      status?: string | undefined;
      raw?: unknown;
    }
  | {
      kind: "image";
      url?: string | undefined;
      mediaType?: string | undefined;
      data?: string | undefined;
      filename?: string | undefined;
    }
  | {
      kind: "unknown";
      blockType: string;
      raw: unknown;
    };

export interface NormalizedAmpMessage {
  id: string;
  version?: number | undefined;
  createdAt?: string | undefined;
  role: "user" | "assistant" | "system" | "tool" | "unknown";
  authorUserID?: string | undefined;
  isHumanUser: boolean;
  model?: string | undefined;
  blocks: NormalizedAmpBlock[];
  raw: AmpRawMessage;
}

function asRecord(val: unknown): Record<string, unknown> | null {
  return val && typeof val === "object" && !Array.isArray(val)
    ? (val as Record<string, unknown>)
    : null;
}

function stringifyCompact(val: unknown, maxLen = 4000): string {
  if (typeof val === "string") return val;
  if (val === null || val === undefined) return "";
  try {
    const out = JSON.stringify(val, null, 2);
    return out.length > maxLen ? `${out.slice(0, maxLen)}\n… (truncated)` : out;
  } catch {
    return String(val);
  }
}

export function summarizeToolInput(name: string, input: unknown): string {
  const rec = asRecord(input);
  if (!rec) {
    if (typeof input === "string" && input.trim()) {
      return input.trim().slice(0, 120);
    }
    return "";
  }
  const preferredKeys = [
    "path",
    "file_path",
    "filePath",
    "cmd",
    "command",
    "pattern",
    "query",
    "url",
    "filePattern",
    "description",
    "prompt",
    "task",
    "threadId",
    "thread_id",
  ];
  for (const key of preferredKeys) {
    const v = rec[key];
    if (typeof v === "string" && v.trim()) {
      const single = v.trim().replace(/\s+/g, " ");
      return single.length > 120 ? `${single.slice(0, 117)}…` : single;
    }
  }
  const firstScalar = Object.entries(rec).find(
    ([, v]) => typeof v === "string" || typeof v === "number" || typeof v === "boolean",
  );
  if (firstScalar) {
    const text = `${firstScalar[0]}=${String(firstScalar[1])}`.replace(/\s+/g, " ");
    return text.length > 100 ? `${text.slice(0, 97)}…` : text;
  }
  return name ? "" : "";
}

function extractToolResultOutput(block: Record<string, unknown>): {
  output: string;
  isError: boolean;
  status?: string | undefined;
} {
  // Amp tool_result blocks often have `{ run: { status, result, error } }` OR Anthropic `{ content, is_error }`
  const run = asRecord(block.run);
  if (run) {
    const status = typeof run.status === "string" ? run.status : undefined;
    const isError =
      status === "error" ||
      status === "rejected-by-user" ||
      status === "cancelled" ||
      Boolean(run.error);
    if (run.error !== undefined) {
      return { output: stringifyCompact(run.error), isError: true, status };
    }
    if (run.result !== undefined) {
      const resRec = asRecord(run.result);
      if (resRec && typeof resRec.output === "string") {
        return { output: resRec.output, isError, status };
      }
      if (resRec && typeof resRec.content === "string") {
        return { output: resRec.content, isError, status };
      }
      return { output: stringifyCompact(run.result), isError, status };
    }
    return { output: stringifyCompact(run), isError, status };
  }

  const isError = Boolean(block.is_error ?? block.isError ?? block.error);
  const status = typeof block.status === "string" ? block.status : isError ? "error" : undefined;
  const content = block.content ?? block.result ?? block.output ?? block.error;
  if (typeof content === "string") {
    return { output: content, isError, status };
  }
  if (Array.isArray(content)) {
    const parts = content.map((item) => {
      const r = asRecord(item);
      if (r && typeof r.text === "string") return r.text;
      return stringifyCompact(item);
    });
    return { output: parts.filter(Boolean).join("\n"), isError, status };
  }
  return { output: stringifyCompact(content), isError, status };
}

function normalizeBlock(rawBlock: unknown): NormalizedAmpBlock | null {
  if (typeof rawBlock === "string") {
    return rawBlock.length > 0 ? { kind: "text", text: rawBlock } : null;
  }
  const rec = asRecord(rawBlock);
  if (!rec) return null;

  const type = typeof rec.type === "string" ? rec.type : "";

  if (type === "text" || type === "input_text" || type === "output_text") {
    const text =
      typeof rec.text === "string"
        ? rec.text
        : typeof rec.content === "string"
          ? rec.content
          : "";
    return text ? { kind: "text", text } : null;
  }

  if (type === "thinking" || type === "reasoning") {
    const text =
      typeof rec.thinking === "string"
        ? rec.thinking
        : typeof rec.text === "string"
          ? rec.text
          : typeof rec.summary === "string"
            ? rec.summary
            : "";
    return { kind: "thinking", text };
  }

  if (type === "redacted_thinking") {
    return { kind: "thinking", text: "(Redacted thinking block)", redacted: true };
  }

  if (type === "tool_use" || type === "server_tool_use" || type === "tool_call") {
    const name = typeof rec.name === "string" ? rec.name : "tool";
    const id =
      typeof rec.id === "string"
        ? rec.id
        : typeof rec.toolUseID === "string"
          ? rec.toolUseID
          : undefined;
    const input = rec.input ?? rec.arguments ?? rec.args;
    return {
      kind: "tool_use",
      id,
      name,
      input,
      summary: summarizeToolInput(name, input),
    };
  }

  if (type === "tool_result" || type === "server_tool_result") {
    const toolUseId =
      typeof rec.tool_use_id === "string"
        ? rec.tool_use_id
        : typeof rec.toolUseID === "string"
          ? rec.toolUseID
          : typeof rec.id === "string"
            ? rec.id
            : undefined;
    const { output, isError, status } = extractToolResultOutput(rec);
    return {
      kind: "tool_result",
      toolUseId,
      output,
      isError,
      status,
      raw: rec,
    };
  }

  if (type === "image" || type === "image_url" || type === "attachment") {
    const source = asRecord(rec.source);
    const imageUrlObj = asRecord(rec.image_url);
    const url =
      typeof rec.url === "string"
        ? rec.url
        : typeof source?.url === "string"
          ? source.url
          : typeof imageUrlObj?.url === "string"
            ? imageUrlObj.url
            : undefined;
    const mediaType =
      typeof source?.media_type === "string"
        ? source.media_type
        : typeof rec.mediaType === "string"
          ? rec.mediaType
          : undefined;
    const data = typeof source?.data === "string" ? source.data : undefined;
    const filename = typeof rec.filename === "string" ? rec.filename : undefined;
    return { kind: "image", url, mediaType, data, filename };
  }

  // Fallback for text-bearing objects without a known `type`
  if (!type && typeof rec.text === "string" && rec.text.trim()) {
    return { kind: "text", text: rec.text };
  }

  return {
    kind: "unknown",
    blockType: type || "object",
    raw: rec,
  };
}

/**
 * Normalizes raw Amp message objects into render-ready transcript messages,
 * pairing tool_result blocks back onto their initiating tool_use cards so tool
 * execution renders cleanly inside the assistant turn.
 */
export function normalizeAmpMessages(rawMessages: readonly AmpRawMessage[]): NormalizedAmpMessage[] {
  const normalized: NormalizedAmpMessage[] = [];
  const toolUseById = new Map<string, Extract<NormalizedAmpBlock, { kind: "tool_use" }>>();

  for (let i = 0; i < rawMessages.length; i++) {
    const raw = rawMessages[i];
    if (!raw || typeof raw !== "object") continue;

    const id =
      typeof raw.messageID === "string" && raw.messageID
        ? raw.messageID
        : `msg-${i}-${raw.messageVersion ?? 0}`;
    const rawRole = typeof raw.role === "string" ? raw.role.toLowerCase() : "";
    let role: NormalizedAmpMessage["role"] =
      rawRole === "user" || rawRole === "assistant" || rawRole === "system" || rawRole === "tool"
        ? rawRole
        : raw.authorUserID
          ? "user"
          : "unknown";

    const content = raw.content ?? raw.parts ?? raw.blocks;
    const rawBlocks: unknown[] = Array.isArray(content)
      ? content
      : content !== undefined && content !== null
        ? [content]
        : typeof raw.text === "string"
          ? [{ type: "text", text: raw.text }]
          : [];

    const blocks: NormalizedAmpBlock[] = [];
    for (const item of rawBlocks) {
      const b = normalizeBlock(item);
      if (!b) continue;
      if (b.kind === "tool_use" && b.id) {
        toolUseById.set(b.id, b);
      }
      blocks.push(b);
    }

    // Pair tool_result blocks back onto their matching tool_use card when found.
    const remainingBlocks: NormalizedAmpBlock[] = [];
    for (const b of blocks) {
      if (b.kind === "tool_result" && b.toolUseId && toolUseById.has(b.toolUseId)) {
        const target = toolUseById.get(b.toolUseId)!;
        target.pairedResult = {
          toolUseId: b.toolUseId,
          output: b.output,
          isError: b.isError,
          status: b.status,
          raw: b.raw,
        };
        continue;
      }
      remainingBlocks.push(b);
    }

    // If a message only existed to deliver paired tool_results, fold it away cleanly.
    if (blocks.length > 0 && remainingBlocks.length === 0) {
      continue;
    }

    // If remaining blocks are strictly unpaired tool_results, tag role as "tool".
    if (
      remainingBlocks.length > 0 &&
      remainingBlocks.every((b) => b.kind === "tool_result") &&
      role === "user" &&
      !raw.authorUserID
    ) {
      role = "tool";
    }

    const usageRec = asRecord(raw.usage);
    const metaRec = asRecord(raw.meta);
    const model =
      typeof raw.model === "string"
        ? raw.model
        : typeof usageRec?.model === "string"
          ? usageRec.model
          : typeof metaRec?.model === "string"
            ? metaRec.model
            : undefined;

    normalized.push({
      id,
      version: typeof raw.messageVersion === "number" ? raw.messageVersion : undefined,
      createdAt: typeof raw.createdAt === "string" ? raw.createdAt : undefined,
      role,
      authorUserID: typeof raw.authorUserID === "string" ? raw.authorUserID : undefined,
      isHumanUser: Boolean(raw.authorUserID),
      model,
      blocks: remainingBlocks,
      raw,
    });
  }

  return normalized;
}

/**
 * Exports a thread and its normalized messages to clean Markdown for easy copying/sharing.
 */
export function exportAmpThreadAsMarkdown(
  thread: AmpThread,
  messages: readonly NormalizedAmpMessage[],
  baseUrl = AMP_DEFAULT_BASE_URL,
): string {
  const lines: string[] = [];
  lines.push(`# ${thread.title || thread.id}`);
  lines.push("");
  lines.push(`- **Thread ID:** \`${thread.id}\``);
  lines.push(`- **URL:** ${ampThreadWebUrl(baseUrl, thread.id)}`);
  if (thread.agentState?.state) lines.push(`- **State:** ${thread.agentState.state}`);
  if (thread.repositories && thread.repositories.length > 0) {
    lines.push(
      `- **Repositories:** ${thread.repositories.map(formatAmpRepoLabel).join(", ")}`,
    );
  }
  lines.push("");

  for (const msg of messages) {
    const label =
      msg.role === "user"
        ? msg.isHumanUser
          ? "User"
          : "User (automated)"
        : msg.role === "assistant"
          ? msg.model
            ? `Assistant (${msg.model})`
            : "Assistant"
          : msg.role.toUpperCase();
    lines.push(`## ${label}${msg.createdAt ? ` · ${msg.createdAt}` : ""}`);
    lines.push("");
    for (const block of msg.blocks) {
      if (block.kind === "text") {
        lines.push(block.text);
        lines.push("");
      } else if (block.kind === "thinking") {
        lines.push(`<details><summary>Thinking</summary>\n\n${block.text}\n\n</details>`);
        lines.push("");
      } else if (block.kind === "tool_use") {
        lines.push(`> **Tool:** \`${block.name}\`${block.summary ? ` — ${block.summary}` : ""}`);
        if (block.pairedResult?.output) {
          lines.push("```");
          lines.push(block.pairedResult.output.slice(0, 1500));
          lines.push("```");
        }
        lines.push("");
      } else if (block.kind === "tool_result") {
        lines.push(`> **Tool Result**${block.isError ? " (error)" : ""}`);
        if (block.output) {
          lines.push("```");
          lines.push(block.output.slice(0, 1500));
          lines.push("```");
        }
        lines.push("");
      } else if (block.kind === "image") {
        lines.push(`![${block.filename || "attachment"}](${block.url || ""})`);
        lines.push("");
      }
    }
  }
  return lines.join("\n").trim() + "\n";
}
