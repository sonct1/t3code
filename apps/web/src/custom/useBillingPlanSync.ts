import { useEffect } from "react";
import { create } from "zustand";
import { persist } from "zustand/middleware";
import {
  normalizeBillingPlan,
  normalizeBillingPlans,
  type BillingPlan,
} from "./billingPlans";
import { mergeBillingPlans } from "./billingPlanMerge";

const endpoint = "http://127.0.0.1:3775/v1/billing";
const baselineKey = "t3code:billing-plans:baseline:v1";
const storageKey = "t3code:billing-plans:v1";

interface BillingPlansState {
  plans: BillingPlan[];
  upsertPlan: (plan: Partial<BillingPlan>) => BillingPlan | null;
  removePlan: (id: string) => void;
  setPlans: (plans: BillingPlan[]) => void;
  toggleStatus: (id: string) => void;
}

export const useBillingPlansStore = create<BillingPlansState>()(
  persist(
    (set) => ({
      plans: [],
      upsertPlan: (raw) => {
        const normalized = normalizeBillingPlan({
          ...raw,
          updatedAt: new Date().toISOString(),
        });
        if (!normalized) return null;
        set((state) => ({
          plans: normalizeBillingPlans([
            ...state.plans.filter((p) => p.id !== normalized.id),
            normalized,
          ]),
        }));
        return normalized;
      },
      removePlan: (id) =>
        set((state) => ({
          plans: state.plans.filter((p) => p.id !== id),
        })),
      setPlans: (plans) => set({ plans: normalizeBillingPlans(plans) }),
      toggleStatus: (id) =>
        set((state) => ({
          plans: state.plans.map((p) =>
            p.id === id
              ? {
                  ...p,
                  status: p.status === "active" ? "canceled" : "active",
                  updatedAt: new Date().toISOString(),
                }
              : p,
          ),
        })),
    }),
    {
      name: storageKey,
      version: 1,
      partialize: (state) => ({ plans: state.plans }),
    },
  ),
);

export const useBillingSyncStatus = create<{ label: string }>(() => ({ label: "" }));

interface BillingSnapshot {
  revision: string;
  plans: BillingPlan[];
}

export function useBillingPlanSync() {
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- syncs billing plans with local loopback companion http://127.0.0.1:3775/v1/billing and focus events
  useEffect(() => {
    if (window.location.protocol !== "t3code:" || window.location.host !== "app") return;
    let disposed = false;
    let busy = false;
    let pending = false;
    let token = "";
    let timer: ReturnType<typeof setTimeout>;
    let revision = "";
    let lastLocal: readonly BillingPlan[] | undefined;
    let applying = false;

    const report = (label: string) => {
      if (!disposed && useBillingSyncStatus.getState().label !== label) {
        useBillingSyncStatus.setState({ label });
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
          const data = (await config.json()) as { token?: string };
          if (!data.token || !/^[a-f0-9]{64}$/.test(data.token)) return;
          token = data.token;
        }
        const request = (body?: string) =>
          fetch(endpoint, {
            method: body ? "POST" : "GET",
            headers: {
              Authorization: `Bearer ${token}`,
              "Content-Type": "application/json",
            },
            ...(body ? { body } : {}),
            cache: "no-store",
            redirect: "error",
            signal: AbortSignal.timeout(5000),
          });

        const response = await request();
        if (!response.ok) {
          if (response.status === 403) token = "";
          if (response.status === 422) {
            report("JSON error · check billing-plans/plans.json");
            return;
          }
          throw new Error("Billing sync service unavailable");
        }
        const snapshot = (await response.json()) as BillingSnapshot;
        if (disposed) return;

        const local = useBillingPlansStore.getState().plans;
        if (lastLocal === local && revision === snapshot.revision) {
          report("JSON synced");
          return;
        }

        const raw = localStorage.getItem(baselineKey);
        const baseline: BillingPlan[] = raw ? JSON.parse(raw) : [];
        const { result, upsert, remove } = mergeBillingPlans(
          baseline,
          local,
          normalizeBillingPlans(snapshot.plans),
        );

        let nextRevision = snapshot.revision;
        if (upsert.length || remove.length) {
          const saved = await request(
            JSON.stringify({ revision: snapshot.revision, upsert, remove }),
          );
          if (saved.status === 403) {
            token = "";
            pending = true;
            return;
          }
          if (saved.status === 409) {
            pending = true;
            return;
          }
          if (!saved.ok) {
            report("Not synced · check plan fields");
            return;
          }
          nextRevision = ((await saved.json()) as BillingSnapshot).revision;
        }

        if (disposed) return;
        if (useBillingPlansStore.getState().plans !== local) {
          const acknowledged = baseline.filter(
            (p) => !remove.includes(p.id) && !upsert.some((u) => u.id === p.id),
          );
          localStorage.setItem(baselineKey, JSON.stringify([...acknowledged, ...upsert]));
          pending = true;
          return;
        }
        if (JSON.stringify(result) !== JSON.stringify(local)) {
          applying = true;
          useBillingPlansStore.setState({ plans: result });
          applying = false;
        }
        localStorage.setItem(baselineKey, JSON.stringify(result));
        lastLocal = useBillingPlansStore.getState().plans;
        revision = nextRevision;
        report("JSON synced");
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

    const unsubscribe = useBillingPlansStore.subscribe((state, previous) => {
      if (!applying && state.plans !== previous.plans) {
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
