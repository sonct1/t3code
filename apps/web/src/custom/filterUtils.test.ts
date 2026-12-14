import * as DateTime from "effect/DateTime";
import { describe, expect, it } from "vite-plus/test";
import { matchesTimeWindow, resolveThreadActivityMs } from "./filterUtils";

const NOW_ISO = "2026-12-14T04:00:00.000Z";
const NOW_MS = Date.parse(NOW_ISO);

describe("resolveThreadActivityMs", () => {
  it("ignores updatedAt bumped by 7-day auto-settle and uses last real user/agent activity", () => {
    const activityMs = resolveThreadActivityMs({
      createdAt: "2026-12-06T16:06:33.684Z",
      updatedAt: "2026-12-13T16:39:43.710Z", // bumped by auto-settle 7d later
      latestUserMessageAt: "2026-12-06T16:35:00.000Z",
      latestRun: {
        requestedAt: "2026-12-06T16:35:00.500Z",
        startedAt: "2026-12-06T16:35:01.000Z",
        completedAt: "2026-12-06T16:39:11.951Z",
      },
      source: {
        latestRunCompletedAt: DateTime.makeUnsafe("2026-12-06T16:39:11.951Z"),
        latestVisibleMessage: {
          updatedAt: DateTime.makeUnsafe("2026-12-06T16:39:11.900Z"),
        },
      },
    });

    expect(activityMs).toBe(Date.parse("2026-12-06T16:39:11.951Z"));
    expect(matchesTimeWindow(activityMs, "custom", "8", "within", NOW_MS)).toBe(false);
    expect(matchesTimeWindow(activityMs, "custom", "12", "within", NOW_MS)).toBe(false);
  });

  it("falls back to createdAt rather than updatedAt for untouched threads that get settled or archived", () => {
    const activityMs = resolveThreadActivityMs({
      createdAt: "2026-12-04T10:00:00.000Z",
      updatedAt: "2026-12-14T03:00:00.000Z",
      latestUserMessageAt: null,
      latestRun: null,
      source: {
        latestRunCompletedAt: null,
        latestVisibleMessage: null,
      },
    });

    expect(activityMs).toBe(Date.parse("2026-12-04T10:00:00.000Z"));
    expect(matchesTimeWindow(activityMs, "custom", "8", "within", NOW_MS)).toBe(false);
  });

  it("ignores legacy presentThreadShell completedAt fallback when source.latestRunCompletedAt is undefined", () => {
    const activityMs = resolveThreadActivityMs({
      createdAt: "2026-12-06T16:00:00.000Z",
      updatedAt: "2026-12-14T03:30:00.000Z",
      latestUserMessageAt: "2026-12-06T16:10:00.000Z",
      latestRun: {
        requestedAt: "2026-12-06T16:10:01.000Z",
        startedAt: "2026-12-06T16:10:02.000Z",
        completedAt: "2026-12-14T03:30:00.000Z", // legacy updatedAt fallback
      },
      source: {
        latestRunCompletedAt: undefined,
      },
    });

    expect(activityMs).toBe(Date.parse("2026-12-06T16:10:02.000Z"));
    expect(matchesTimeWindow(activityMs, "custom", "8", "within", NOW_MS)).toBe(false);
  });

  it("picks the newest of user message, agent run, visible message, and pending agent request", () => {
    const activityMs = resolveThreadActivityMs({
      createdAt: "2026-12-01T00:00:00.000Z",
      updatedAt: "2026-12-14T03:59:00.000Z",
      latestUserMessageAt: "2026-12-13T22:00:00.000Z",
      latestRun: {
        requestedAt: "2026-12-13T22:00:01.000Z",
        startedAt: "2026-12-13T22:00:02.000Z",
        completedAt: "2026-12-13T22:15:00.000Z",
      },
      source: {
        latestRunCompletedAt: DateTime.makeUnsafe("2026-12-13T22:15:00.000Z"),
        pendingRuntimeRequest: {
          createdAt: DateTime.makeUnsafe("2026-12-14T01:00:00.000Z"),
        },
      },
    });

    expect(activityMs).toBe(Date.parse("2026-12-14T01:00:00.000Z"));
    expect(matchesTimeWindow(activityMs, "custom", "8", "within", NOW_MS)).toBe(true);
  });
});

describe("matchesTimeWindow", () => {
  it("treats actively working threads as active now for both within and older directions", () => {
    const tenHoursAgo = NOW_MS - 10 * 60 * 60_000;
    expect(matchesTimeWindow(tenHoursAgo, "custom", "8", "within", NOW_MS, false)).toBe(false);
    expect(matchesTimeWindow(tenHoursAgo, "custom", "8", "within", NOW_MS, true)).toBe(true);
    expect(matchesTimeWindow(tenHoursAgo, "custom", "8", "older", NOW_MS, false)).toBe(true);
    expect(matchesTimeWindow(tenHoursAgo, "custom", "8", "older", NOW_MS, true)).toBe(false);
  });
});
