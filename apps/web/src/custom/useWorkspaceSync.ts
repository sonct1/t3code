import { useEffect, useRef } from "react";

import { useCustomWorkspaceStore } from "./workspaceStore";

const LOCAL_SYNC_TS_KEY = "t3_custom_workspace_sync_ts";

interface SyncPayload {
  updatedAt: number;
  configJson: string;
}

function isDesktopElectron(): boolean {
  return typeof window !== "undefined" && "desktopBridge" in window;
}

function getSyncEndpoint(): string | null {
  if (typeof window === "undefined") return null;
  // When opened via our :3774 Tailscale PWA proxy, use same-origin relative path
  if (window.location.port === "3774") {
    return "/api/custom-workspace";
  }
  // When opened in local Desktop Electron / localhost, sync to the local :3774 proxy
  if (
    isDesktopElectron() ||
    window.location.protocol === "file:" ||
    window.location.protocol === "app:" ||
    window.location.hostname === "127.0.0.1" ||
    window.location.hostname === "localhost"
  ) {
    return "http://127.0.0.1:3774/api/custom-workspace";
  }
  return null;
}

function readLocalSyncTs(): number {
  try {
    const raw = window.localStorage.getItem(LOCAL_SYNC_TS_KEY);
    const n = raw ? Number(raw) : 0;
    return Number.isFinite(n) ? n : 0;
  } catch {
    return 0;
  }
}

function writeLocalSyncTs(ts: number): void {
  try {
    window.localStorage.setItem(LOCAL_SYNC_TS_KEY, String(ts));
  } catch {
    // ignore
  }
}

/**
 * Lightweight two-way sync of Groups, Labels, Notes, Parent overrides, and Saved Lenses
 * between T3 Desktop and the Android/mobile PWA via the local :3774 proxy.
 * Fails silently when the proxy is not running.
 */
export function useWorkspaceSync(): void {
  const applyingRemoteRef = useRef(false);
  const lastPushedJsonRef = useRef<string>("");
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const endpoint = getSyncEndpoint();
    if (!endpoint) return;

    let cancelled = false;

    const pushLocal = async (ts: number) => {
      const store = useCustomWorkspaceStore.getState();
      const configJson = store.exportConfigJson();
      if (configJson === lastPushedJsonRef.current) return;
      try {
        const res = await fetch(endpoint, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ updatedAt: ts, configJson } satisfies SyncPayload),
        });
        if (res.ok) {
          lastPushedJsonRef.current = configJson;
          writeLocalSyncTs(ts);
        }
      } catch {
        // Proxy not running or offline — stay purely local
      }
    };

    const pullRemote = async () => {
      try {
        const res = await fetch(endpoint, { method: "GET", cache: "no-store" });
        if (cancelled) return;
        if (res.status === 204 || res.status === 404) {
          // Only Desktop seeds an empty sync file automatically (prevents fresh mobile browser from seeding demo defaults)
          if (isDesktopElectron()) {
            await pushLocal(Date.now());
          }
          return;
        }
        if (!res.ok) return;
        const payload = (await res.json()) as Partial<SyncPayload>;
        if (!payload || typeof payload.configJson !== "string" || typeof payload.updatedAt !== "number") {
          return;
        }
        const localTs = readLocalSyncTs();
        if (payload.updatedAt > localTs) {
          applyingRemoteRef.current = true;
          try {
            const ok = useCustomWorkspaceStore.getState().importConfigJson(payload.configJson);
            if (ok) {
              lastPushedJsonRef.current = payload.configJson;
              writeLocalSyncTs(payload.updatedAt);
            }
          } finally {
            applyingRemoteRef.current = false;
          }
        } else if (localTs > payload.updatedAt) {
          await pushLocal(localTs);
        }
      } catch {
        // Proxy unreachable — stay purely local
      }
    };

    void pullRemote();

    // Subscribe to workspace mutations and push debounced updates
    const unsubscribe = useCustomWorkspaceStore.subscribe((state, prev) => {
      if (applyingRemoteRef.current) return;
      const changed =
        state.groups !== prev.groups ||
        state.labels !== prev.labels ||
        state.threadLabels !== prev.threadLabels ||
        state.parentByThreadKey !== prev.parentByThreadKey ||
        state.threadLinks !== prev.threadLinks ||
        state.groupNotes !== prev.groupNotes ||
        state.savedLenses !== prev.savedLenses ||
        state.feedSavedLenses !== prev.feedSavedLenses ||
        state.canvasSavedLenses !== prev.canvasSavedLenses ||
        state.pinnedOverrides !== prev.pinnedOverrides ||
        state.councilPresets !== prev.councilPresets ||
        state.councils !== prev.councils ||
        state.swarmPresets !== prev.swarmPresets ||
        state.swarms !== prev.swarms ||
        state.sharedSwarmLaneLimits !== prev.sharedSwarmLaneLimits;
      if (!changed) return;

      const now = Date.now();
      writeLocalSyncTs(now);
      if (debounceRef.current) clearTimeout(debounceRef.current);
      debounceRef.current = setTimeout(() => {
        void pushLocal(now);
      }, 600);
    });

    const onVisible = () => {
      if (document.visibilityState === "visible") {
        void pullRemote();
      }
    };
    document.addEventListener("visibilitychange", onVisible);

    return () => {
      cancelled = true;
      unsubscribe();
      document.removeEventListener("visibilitychange", onVisible);
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, []);
}
