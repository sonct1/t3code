import { describe, expect, it } from "vite-plus/test";
import {
  computeNextRenewalDate,
  countRenewingSoon,
  cycleProgressPercent,
  daysUntilIso,
  effectiveRenewalDate,
  exportBillingPlansJson,
  findMatchingBillingPlan,
  formatFullDate,
  formatShortDate,
  isValidHttpUrl,
  normalizeBillingPlan,
  parseBillingPlansJson,
  uniquePlanId,
  type BillingPlan,
} from "./billingPlans";
import { mergeBillingPlans } from "./billingPlanMerge";

const NOW = new Date(2026, 11, 24, 10, 0, 0).getTime(); // 2026-12-24

describe("billingPlans", () => {
  it("computes next monthly renewal date without month-end drift and advances future start dates", () => {
    expect(computeNextRenewalDate("2026-09-26", "monthly", undefined, NOW)).toBe("2026-12-26");
    // Jan 31 -> Feb 28 -> Mar 31 (no drift to Mar 28)
    expect(
      computeNextRenewalDate("2026-01-31", "monthly", undefined, new Date(2026, 1, 10).getTime()),
    ).toBe("2026-02-28");
    expect(
      computeNextRenewalDate("2026-01-31", "monthly", undefined, new Date(2026, 2, 10).getTime()),
    ).toBe("2026-03-31");
    // Future start date still computes first renewal 1 cycle later
    expect(computeNextRenewalDate("2027-01-10", "monthly", undefined, NOW)).toBe("2027-02-10");
  });

  it("rolls past active renewal dates forward without drift while keeping canceled dates fixed", () => {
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

    const monthEnd = normalizeBillingPlan({
      id: "end-of-month",
      provider: "claude",
      planName: "Claude Pro",
      startDate: "2026-01-31",
      nextRenewalDate: "2026-01-31",
      cycle: "monthly",
      status: "active",
    })!;
    expect(effectiveRenewalDate(monthEnd, new Date(2026, 2, 15).getTime())).toBe("2026-03-31");

    const canceled: BillingPlan = { ...active, status: "canceled" };
    expect(effectiveRenewalDate(canceled, NOW)).toBe("2026-11-26");
    expect(countRenewingSoon([canceled], NOW)).toBe(0);
  });

  it("deduplicates plan IDs and validates http/https URLs strictly", () => {
    const existing = new Set(["codex-chatgpt-plus", "codex-chatgpt-plus-2"]);
    expect(uniquePlanId("codex-chatgpt-plus", existing)).toBe("codex-chatgpt-plus-3");
    expect(uniquePlanId("claude-pro", existing)).toBe("claude-pro");

    expect(isValidHttpUrl("https://chatgpt.com/#settings/Subscription")).toBe(true);
    expect(isValidHttpUrl("https://")).toBe(false);
    expect(isValidHttpUrl("http://bad host/path")).toBe(false);
    expect(isValidHttpUrl("javascript:alert(1)")).toBe(false);
    expect(isValidHttpUrl("claude.ai/settings/billing")).toBe(false);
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

  it("merges local and remote billing plans cleanly across timezone offsets", () => {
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
    // 2026-12-24T04:00:00Z (04:00 UTC) is LATER than 2026-12-24T10:00:00+07:00 (03:00 UTC)
    const localOlder = [
      { ...base[0]!, paymentCard: "Visa **1111", updatedAt: "2026-12-24T10:00:00+07:00" },
    ];
    const remoteNewer = [
      { ...base[0]!, paymentCard: "Visa **9999", updatedAt: "2026-12-24T04:00:00Z" },
    ];
    const merged = mergeBillingPlans(base, localOlder, remoteNewer);
    expect(merged.result).toHaveLength(1);
    expect(merged.result[0]?.paymentCard).toBe("Visa **9999");
    expect(merged.upsert).toHaveLength(0);
  });

  it("matches sidebar quota provider/account to the right billing plan without cross-account leaks", () => {
    const plans = [
      normalizeBillingPlan({
        id: "antigravity-agy1",
        provider: "antigravity",
        accountLabel: "agy1",
        planName: "Antigravity",
        startDate: "2026-11-27",
        nextRenewalDate: "2026-12-27",
        cycle: "monthly",
        status: "active",
      })!,
      normalizeBillingPlan({
        id: "antigravity-sonct",
        provider: "antigravity",
        accountLabel: "sonct_chat",
        planName: "Antigravity",
        startDate: "2026-12-03",
        nextRenewalDate: "2027-01-03",
        cycle: "monthly",
        status: "active",
      })!,
      normalizeBillingPlan({
        id: "claude-pro",
        provider: "claude",
        planName: "Claude Pro",
        startDate: "2026-12-01",
        nextRenewalDate: "2027-01-01",
        cycle: "monthly",
        status: "active",
      })!,
    ];

    expect(findMatchingBillingPlan(plans, "pool:antigravity", "sonct_chat", "Antigravity")?.id).toBe(
      "antigravity-sonct",
    );
    expect(findMatchingBillingPlan(plans, "pool:antigravity", "agy1", "Antigravity")?.id).toBe(
      "antigravity-agy1",
    );
    expect(findMatchingBillingPlan(plans, "pool:antigravity", "other_acct", "Antigravity")).toBeNull();
    expect(findMatchingBillingPlan(plans, "pool:claudeAgent", "Claude", "Claude")?.id).toBe(
      "claude-pro",
    );
    expect(formatShortDate("2026-12-27")).toBe("27/12/2026");
    expect(formatFullDate("2027-01-03")).toBe("03/01/2027");
  });
});
