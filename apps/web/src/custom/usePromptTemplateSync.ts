import { useEffect } from "react";
import { create } from "zustand";
import { useCustomWorkspaceStore } from "./workspaceStore";
import { mergePromptTemplates } from "./promptTemplateMerge";
import type { PromptTemplate } from "./promptTemplates";

const endpoint = "http://127.0.0.1:3775/v1/templates";
const baselineKey = "t3code:prompt-files:baseline:v1";
const backupKey = "t3code:prompt-files:migration:v1";
export const useTemplateSyncStatus = create<{ label: string }>(() => ({ label: "" }));

interface Snapshot {
  revision: string;
  templates: PromptTemplate[];
}

export function usePromptTemplateSync() {
  useEffect(() => {
    if (window.location.protocol !== "t3code:" || window.location.host !== "app") return;
    let disposed = false;
    let busy = false;
    let pending = false;
    let token = "";
    let timer: ReturnType<typeof setTimeout>;
    let revision = "";
    let lastLocal: readonly PromptTemplate[] | undefined;
    let applying = false;
    let conflict = "";
    const report = (label: string) => {
      if (!disposed && useTemplateSyncStatus.getState().label !== label) {
        useTemplateSyncStatus.setState({ label });
      }
    };
    const schedule = (delay: number) => {
      clearTimeout(timer);
      if (!disposed) timer = setTimeout(() => void sync(), delay);
    };
    async function sync() {
      if (disposed) return;
      if (busy) {
        pending = true;
        return;
      }
      busy = true;
      let interval = document.hidden ? 15000 : 3000;
      try {
        if (!token) {
          const config = await fetch("/prompt-template-sync.json", { cache: "no-store" });
          if (!config.ok) {
            interval = 60000;
            return;
          }
          const data = await config.json() as { token?: string };
          if (!data.token || !/^[a-f0-9]{64}$/.test(data.token)) return;
          token = data.token;
        }
        const request = (body?: string) => fetch(endpoint, {
          method: body ? "POST" : "GET",
          headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
          ...(body ? { body } : {}),
          cache: "no-store",
          redirect: "error",
          signal: AbortSignal.timeout(5000),
        });
        const response = await request();
        if (!response.ok) {
          if (response.status === 403) token = "";
          if (response.status === 422) {
            report("Markdown error · check template files");
            return;
          }
          throw new Error("Template service unavailable");
        }
        const snapshot = await response.json() as Snapshot;
        if (disposed) return;
        const local = useCustomWorkspaceStore.getState().promptTemplates;
        if (lastLocal === local && revision === snapshot.revision) {
          report(conflict || "Markdown synced");
          return;
        }
        const raw = localStorage.getItem(baselineKey);
        if (raw === null && local.length && localStorage.getItem(backupKey) === null) {
          localStorage.setItem(backupKey, JSON.stringify(local));
        }
        const baseline: PromptTemplate[] = raw ? JSON.parse(raw) : [];
        const { result, upsert, remove, conflicts } = mergePromptTemplates(baseline, local, snapshot.templates);
        let nextRevision = snapshot.revision;
        if (upsert.length || remove.length) {
          const saved = await request(JSON.stringify({ revision: snapshot.revision, upsert, remove }));
          if (saved.status === 409) {
            pending = true;
            return;
          }
          if (!saved.ok) {
            report("Not synced · check template names and content");
            return;
          }
          nextRevision = (await saved.json() as Snapshot).revision;
        }
        if (disposed) return;
        if (conflicts.length) conflict = `Conflict saved as ::${conflicts.join(", ::")}`;
        if (useCustomWorkspaceStore.getState().promptTemplates !== local) {
          // Only acknowledge writes, never replace an edit made while the POST was in flight.
          const acknowledged = baseline.filter((t) => !remove.includes(t.name) && !upsert.some((u) => u.name === t.name));
          localStorage.setItem(baselineKey, JSON.stringify([...acknowledged, ...upsert]));
          pending = true;
          return;
        }
        if (JSON.stringify(result) !== JSON.stringify(local)) {
          applying = true;
          useCustomWorkspaceStore.setState({ promptTemplates: result });
          applying = false;
        }
        localStorage.setItem(baselineKey, JSON.stringify(result));
        lastLocal = useCustomWorkspaceStore.getState().promptTemplates;
        revision = nextRevision;
        report(conflict || "Markdown synced");
      } catch {
        report("Offline · saved locally");
        interval = 10000;
      } finally {
        applying = false;
        busy = false;
        schedule(pending ? 100 : interval);
        pending = false;
      }
    }
    const unsubscribe = useCustomWorkspaceStore.subscribe((state, previous) => {
      if (!applying && state.promptTemplates !== previous.promptTemplates) {
        if (token) report("Syncing…");
        schedule(100);
      }
    });
    const wake = () => schedule(0);
    window.addEventListener("focus", wake);
    wake();
    return () => {
      disposed = true;
      clearTimeout(timer);
      unsubscribe();
      window.removeEventListener("focus", wake);
    };
  }, []);
}
