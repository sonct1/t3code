import { describe, expect, it } from "vite-plus/test";
import {
  QUOTA_STALE_AFTER_MS,
  maxQuotaSeverity,
  shouldAutoRefreshQuotas,
  sortQuotaProviders,
} from "./SubscriptionQuotas";

describe("sortQuotaProviders", () => {
  it("ranks locked -> low -> overPace -> lowest remaining % -> label", () => {
    const sorted = sortQuotaProviders([
      { label: "Zeta", severity: "ok", tightestRemaining: 90 },
      { label: "Claude", severity: "low", tightestRemaining: 8 },
      { label: "Codex", severity: "locked", tightestRemaining: 0 },
      { label: "Agy", severity: "overPace", tightestRemaining: 42 },
      { label: "Alpha", severity: "ok", tightestRemaining: 65 },
      { label: "Beta", severity: "ok", tightestRemaining: 65 },
    ]);

    expect(sorted.map((item) => item.label)).toEqual([
      "Codex",
      "Claude",
      "Agy",
      "Alpha",
      "Beta",
      "Zeta",
    ]);
  });

  it("maxQuotaSeverity picks the stricter severity", () => {
    expect(maxQuotaSeverity("ok", "overPace")).toBe("overPace");
    expect(maxQuotaSeverity("overPace", "low")).toBe("low");
    expect(maxQuotaSeverity("low", "locked")).toBe("locked");
    expect(maxQuotaSeverity("locked", "ok")).toBe("locked");
  });
});

describe("shouldAutoRefreshQuotas", () => {
  const now = 1_700_000_000_000;

  it("refreshes when never polled and cache is missing or stale", () => {
    expect(shouldAutoRefreshQuotas(0, null, now)).toBe(true);
    expect(shouldAutoRefreshQuotas(0, now - QUOTA_STALE_AFTER_MS - 1, now)).toBe(true);
  });

  it("skips refresh when cache is fresh or within cooldown", () => {
    expect(shouldAutoRefreshQuotas(0, now - 60_000, now)).toBe(false);
    expect(shouldAutoRefreshQuotas(now - 30_000, now - QUOTA_STALE_AFTER_MS - 5_000, now)).toBe(
      false,
    );
  });
});
