import { describe, expect, it } from "vite-plus/test";
import {
  computeNextRenewalDate,
  countRenewingSoon,
  cycleProgressPercent,
  daysUntilIso,
  effectiveRenewalDate,
  exportBillingPlansJson,
  normalizeBillingPlan,
  parseBillingPlansJson,
  type BillingPlan,
} from "./billingPlans";
import { mergeBillingPlans } from "./billingPlanMerge";

const NOW = new Date(2026, 11, 24, 10, 0, 0).getTime(); // 2026-12-24

describe("billingPlans", () => {
  it("computes next monthly renewal date from startDate", () => {
    expect(computeNextRenewalDate("2026-09-26", "monthly", undefined, NOW)).toBe("2026-12-26");
    expect(computeNextRenewalDate("2026-01-31", "monthly", undefined, new Date(2026, 1, 10).getTime())).toBe(
      "2026-02-28",
    );
  });

  it("rolls past active renewal dates forward while keeping canceled dates fixed", () => {
    const active = normalizeBillingPlan({
      id: "codex-plus",
      provider: "codex",
      planName: "ChatGPT Plus",
      startDate: "2026-09-26",
      nextRenewalDate: "2026-11-26",
      cycle: "monthly",
      paymentCard: "Visa **4242",
      status: "active",
    })!;
    expect(effectiveRenewalDate(active, NOW)).toBe("2026-12-26");
    expect(daysUntilIso(effectiveRenewalDate(active, NOW), NOW)).toBe(2);
    expect(cycleProgressPercent(active, NOW)).toBeGreaterThan(85);
    expect(countRenewingSoon([active], NOW)).toBe(1);

    const canceled: BillingPlan = { ...active, status: "canceled" };
    expect(effectiveRenewalDate(canceled, NOW)).toBe("2026-11-26");
    expect(countRenewingSoon([canceled], NOW)).toBe(0);
  });

  it("round-trips JSON with paymentCard and billingUrl", () => {
    const plan = normalizeBillingPlan({
      id: "claude-pro",
      provider: "claude",
      planName: "Claude Pro",
      accountLabel: "son@example.com",
      paymentCard: "Mastercard **8891",
      startDate: "2026-10-29",
      nextRenewalDate: "2026-12-29",
      cycle: "monthly",
      price: 20,
      currency: "USD",
      billingUrl: "https://claude.ai/settings/billing",
      notes: "Cancel if unused",
      remindDaysBefore: 5,
      status: "active",
    })!;
    const parsed = parseBillingPlansJson(exportBillingPlansJson([plan]));
    expect(parsed).toHaveLength(1);
    expect(parsed[0]?.paymentCard).toBe("Mastercard **8891");
    expect(parsed[0]?.billingUrl).toBe("https://claude.ai/settings/billing");
  });

  it("merges local and remote billing plans cleanly", () => {
    const base = [
      normalizeBillingPlan({
        id: "codex-plus",
        provider: "codex",
        planName: "ChatGPT Plus",
        startDate: "2026-09-26",
        nextRenewalDate: "2026-12-26",
        cycle: "monthly",
        status: "active",
      })!,
    ];
    const remoteAdded = [
      ...base,
      normalizeBillingPlan({
        id: "claude-pro",
        provider: "claude",
        planName: "Claude Pro",
        startDate: "2026-10-29",
        nextRenewalDate: "2026-12-29",
        cycle: "monthly",
        paymentCard: "Visa **4242",
        status: "active",
      })!,
    ];
    const localEdited = [
      { ...base[0]!, paymentCard: "Visa **1111", updatedAt: "2026-12-24T10:00:00Z" },
    ];
    const merged = mergeBillingPlans(base, localEdited, remoteAdded);
    expect(merged.result).toHaveLength(2);
    expect(merged.upsert).toHaveLength(1);
    expect(merged.upsert[0]?.id).toBe("codex-plus");
    expect(merged.result.find((p) => p.id === "claude-pro")?.paymentCard).toBe("Visa **4242");
  });
});
