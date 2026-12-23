import { describe, expect, it } from "vite-plus/test";
import { activeFirst, summaryWindows } from "./quotaSummary";

describe("compact quota selection", () => {
  const session = { kind: "session", label: "Session", stale: false };
  const weekly = { kind: "weekly", label: "Weekly", stale: false };
  const secondary = { ...weekly, label: "Claude and GPT weekly" };

  it("keeps the general session and weekly limits separate and in order", () => {
    expect(summaryWindows([secondary, weekly, session])).toEqual([session, weekly]);
    expect(summaryWindows([secondary, session])).toEqual([session]);
  });

  it("omits expired limits and supports providers with different windows", () => {
    const expired = { ...session, stale: true };
    const monthly = { ...session, kind: "monthly", label: "Monthly" };
    expect(summaryWindows([expired, weekly])).toEqual([weekly]);
    expect(summaryWindows([expired])).toEqual([]);
    expect(summaryWindows([monthly])).toEqual([monthly]);
  });

  it("moves the selected provider into the first three without modifying the input", () => {
    const providers = [0, 1, 2, 3, 4].map((id) => ({ id, active: id === 4 }));
    expect(activeFirst(providers).slice(0, 3).map((p) => p.id)).toEqual([4, 0, 1]);
    expect(providers[0]?.id).toBe(0);
  });
});
