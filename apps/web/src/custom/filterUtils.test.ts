import * as DateTime from "effect/DateTime";
import { describe, expect, it } from "vite-plus/test";
import {
  collectVisibleSidebarThreadKeys,
  computeCanvasVisibleThreadSets,
  DEFAULT_CUSTOM_FILTERS,
  deriveCustomThreadStatus,
  isVisibleSidebarRoot,
  matchesTimeWindow,
  passesStatusConstraint,
  resolveThreadActivityMs,
} from "./filterUtils";
import type { CustomThreadItem, CustomThreadLink } from "./types";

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

function makeThread(
  overrides: Partial<CustomThreadItem> & Pick<CustomThreadItem, "key" | "status">,
): CustomThreadItem {
  const [envId = "env-1", id = overrides.key] = overrides.key.split(":");
  return {
    id,
    environmentId: envId,
    environmentLabel: "Local",
    deviceLabel: "Local",
    projectId: "proj-1",
    projectName: "t3code",
    title: overrides.key,
    branch: null,
    hasPendingApproval: false,
    pinned: false,
    updatedAtMs: NOW_MS - 60_000,
    nativeParentKey: null,
    ...overrides,
  };
}

describe("deriveCustomThreadStatus", () => {
  it("prioritizes archived > settled > working > idle", () => {
    expect(
      deriveCustomThreadStatus({
        archivedAt: "2026-12-14T03:00:00.000Z",
        settledOverride: "settled",
        remoteWorking: true,
        runningSubagentCount: 2,
      }),
    ).toBe("archived");

    // Settled thread must stay settled even if stale remoteWorking/subagent/run flags exist
    expect(
      deriveCustomThreadStatus({
        settledOverride: "settled",
        settledAt: "2026-12-14T03:00:00.000Z",
        remoteWorking: true,
        runningSubagentCount: 1,
        latestRun: { status: "running" },
      }),
    ).toBe("settled");

    // Auto-settled (settledAt without active override) -> settled
    expect(
      deriveCustomThreadStatus({
        settledOverride: null,
        settledAt: "2026-12-14T03:00:00.000Z",
        latestRun: { status: "completed" },
      }),
    ).toBe("settled");

    // User-unsettled (settledOverride === "active") -> idle or working
    expect(
      deriveCustomThreadStatus({
        settledOverride: "active",
        settledAt: "2026-12-14T03:00:00.000Z",
        latestRun: { status: "completed" },
      }),
    ).toBe("idle");

    expect(
      deriveCustomThreadStatus({
        settledOverride: "active",
        settledAt: null,
        latestRun: { status: "running" },
      }),
    ).toBe("working");
  });
});

describe("collectVisibleSidebarThreadKeys", () => {
  it("never pulls settled or archived parents into working+idle views and promotes matching children to root", () => {
    const settledParent = makeThread({ key: "env-1:parent-settled", status: "settled" });
    const idleChild = makeThread({
      key: "env-1:child-idle",
      status: "idle",
      nativeParentKey: settledParent.key,
    });
    const settledSolo = makeThread({ key: "env-1:solo-settled", status: "settled" });
    const workingThread = makeThread({ key: "env-1:working", status: "working" });
    const archivedParent = makeThread({ key: "env-1:parent-archived", status: "archived" });
    const workingChildOfArchived = makeThread({
      key: "env-1:child-working",
      status: "working",
      nativeParentKey: archivedParent.key,
    });

    const allThreads = [
      settledParent,
      idleChild,
      settledSolo,
      workingThread,
      archivedParent,
      workingChildOfArchived,
    ];
    const effectiveParentOf = new Map<string, string>([
      [idleChild.key, settledParent.key],
      [workingChildOfArchived.key, archivedParent.key],
    ]);
    const statuses = ["working", "idle"] as const;

    const visible = collectVisibleSidebarThreadKeys({
      allThreads,
      statuses,
      effectiveParentOf,
      excludedKeys: new Set(),
      matchesFilter: (t) => passesStatusConstraint(t.status, statuses),
    });

    expect(visible.has(settledParent.key)).toBe(false);
    expect(visible.has(settledSolo.key)).toBe(false);
    expect(visible.has(archivedParent.key)).toBe(false);
    expect(visible.has(idleChild.key)).toBe(true);
    expect(visible.has(workingThread.key)).toBe(true);
    expect(visible.has(workingChildOfArchived.key)).toBe(true);

    // Matching children whose settled/archived parent is hidden must be promoted to root rows
    expect(isVisibleSidebarRoot(idleChild.key, effectiveParentOf, visible)).toBe(true);
    expect(isVisibleSidebarRoot(workingChildOfArchived.key, effectiveParentOf, visible)).toBe(true);
  });

  it("retains an idle parent when a child matches a narrower query and both obey the status filter", () => {
    const idleParent = makeThread({ key: "env-1:parent-idle", status: "idle", title: "Parent" });
    const idleChild = makeThread({
      key: "env-1:child-match",
      status: "idle",
      title: "Needle",
      nativeParentKey: idleParent.key,
    });
    const effectiveParentOf = new Map<string, string>([[idleChild.key, idleParent.key]]);
    const statuses = ["working", "idle"] as const;

    const visible = collectVisibleSidebarThreadKeys({
      allThreads: [idleParent, idleChild],
      statuses,
      effectiveParentOf,
      excludedKeys: new Set(),
      matchesFilter: (t) => passesStatusConstraint(t.status, statuses) && t.title === "Needle",
    });

    expect(visible.has(idleParent.key)).toBe(true);
    expect(visible.has(idleChild.key)).toBe(true);
    expect(isVisibleSidebarRoot(idleParent.key, effectiveParentOf, visible)).toBe(true);
    expect(isVisibleSidebarRoot(idleChild.key, effectiveParentOf, visible)).toBe(false);
  });
});

describe("computeCanvasVisibleThreadSets", () => {
  it("never leaks settled threads via pinnedSpots, pinnedShelfKeys, attached owners, parent edges, or threadLinks", () => {
    const settledDragged = makeThread({ key: "env-1:settled-dragged", status: "settled" });
    const settledShelf = makeThread({ key: "env-1:settled-shelf", status: "settled" });
    const settledWithNote = makeThread({ key: "env-1:settled-note", status: "settled" });
    const settledParent = makeThread({ key: "env-1:settled-parent", status: "settled" });
    const settledLinked = makeThread({ key: "env-1:settled-linked", status: "settled" });
    const idleChild = makeThread({
      key: "env-1:idle-child",
      status: "idle",
      nativeParentKey: settledParent.key,
    });
    const workingHub = makeThread({ key: "env-1:working-hub", status: "working" });

    const links: CustomThreadLink[] = [
      {
        id: "lnk-1",
        fromKey: workingHub.key,
        toKey: settledLinked.key,
        kind: "related",
        createdAtMs: NOW_MS,
      },
    ];

    const { visibleThreads, shelfThreads } = computeCanvasVisibleThreadSets({
      allThreads: [
        settledDragged,
        settledShelf,
        settledWithNote,
        settledParent,
        settledLinked,
        idleChild,
        workingHub,
      ],
      activeFilters: { ...DEFAULT_CUSTOM_FILTERS, statuses: ["working", "idle"] },
      liveOnly: false,
      activePinnedSpots: { [settledDragged.key]: { x: 100, y: 100 } },
      pinnedShelfKeys: [settledShelf.key],
      attachedOwnerKeys: new Set([settledWithNote.key]),
      groups: [],
      groupOfThread: new Map(),
      effectiveLabelsOfThread: new Map(),
      parentByThreadKey: { [idleChild.key]: settledParent.key },
      threadLinks: links,
      nowMs: NOW_MS,
    });

    const visibleKeys = visibleThreads.map((t) => t.key);
    expect(visibleKeys).toEqual([idleChild.key, workingHub.key]);
    expect(shelfThreads).toEqual([]);
  });

  it("enforces project/environment filters even for cards that have saved drag coordinates", () => {
    const projAThread = makeThread({
      key: "env-1:proj-a",
      status: "idle",
      projectId: "proj-a",
    });
    const projBThread = makeThread({
      key: "env-1:proj-b",
      status: "idle",
      projectId: "proj-b",
    });

    const { visibleThreads } = computeCanvasVisibleThreadSets({
      allThreads: [projAThread, projBThread],
      activeFilters: {
        ...DEFAULT_CUSTOM_FILTERS,
        statuses: ["working", "idle"],
        projectIds: ["proj-b"],
      },
      liveOnly: false,
      activePinnedSpots: { [projAThread.key]: { x: 50, y: 80 } },
      pinnedShelfKeys: [],
      attachedOwnerKeys: new Set(),
      groups: [],
      groupOfThread: new Map(),
      effectiveLabelsOfThread: new Map(),
      parentByThreadKey: {},
      threadLinks: [],
      nowMs: NOW_MS,
    });

    expect(visibleThreads.map((t) => t.key)).toEqual([projBThread.key]);
  });
});
