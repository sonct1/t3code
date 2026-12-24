import type { BillingPlan } from "./billingPlans";

function canonical(plan: BillingPlan): string {
  return JSON.stringify({
    id: plan.id,
    provider: plan.provider,
    providerLabel: plan.providerLabel ?? "",
    accountLabel: plan.accountLabel ?? "",
    planName: plan.planName,
    startDate: plan.startDate,
    nextRenewalDate: plan.nextRenewalDate,
    cycle: plan.cycle,
    cycleDays: plan.cycleDays ?? null,
    price: plan.price ?? null,
    currency: plan.currency ?? "",
    paymentCard: plan.paymentCard ?? "",
    remindDaysBefore: plan.remindDaysBefore,
    status: plan.status,
    billingUrl: plan.billingUrl ?? "",
    notes: plan.notes ?? "",
  });
}

function same(a: BillingPlan | undefined, b: BillingPlan | undefined): boolean {
  if (!a || !b) return a === b;
  return canonical(a) === canonical(b);
}

export interface BillingMergeResult {
  result: BillingPlan[];
  upsert: BillingPlan[];
  remove: string[];
}

export function mergeBillingPlans(
  baseline: readonly BillingPlan[],
  local: readonly BillingPlan[],
  remote: readonly BillingPlan[],
): BillingMergeResult {
  const baseMap = new Map(baseline.map((p) => [p.id, p]));
  const localMap = new Map(local.map((p) => [p.id, p]));
  const remoteMap = new Map(remote.map((p) => [p.id, p]));
  const ids = new Set([...baseMap.keys(), ...localMap.keys(), ...remoteMap.keys()]);

  const result: BillingPlan[] = [];
  const upsert: BillingPlan[] = [];
  const remove: string[] = [];

  for (const id of [...ids].sort()) {
    const b = baseMap.get(id);
    const l = localMap.get(id);
    const r = remoteMap.get(id);
    const localChanged = !same(l, b);
    const remoteChanged = !same(r, b);

    if (!localChanged && !remoteChanged) {
      if (r) result.push(r);
      continue;
    }
    if (localChanged && !remoteChanged) {
      if (l) {
        result.push(l);
        upsert.push(l);
      } else if (r) {
        remove.push(id);
      }
      continue;
    }
    if (!localChanged && remoteChanged) {
      if (r) result.push(r);
      continue;
    }
    // Both changed: prefer whichever has a newer parsed timestamp, defaulting to remote.
    if (l && r) {
      const lTime = l.updatedAt ? Date.parse(l.updatedAt) : Number.NaN;
      const rTime = r.updatedAt ? Date.parse(r.updatedAt) : Number.NaN;
      const winner =
        Number.isFinite(lTime) && Number.isFinite(rTime) && lTime > rTime ? l : r;
      result.push(winner);
      if (winner === l && !same(l, r)) upsert.push(l);
    } else if (l) {
      result.push(l);
      upsert.push(l);
    } else if (r) {
      result.push(r);
    }
  }

  return { result, upsert, remove };
}
