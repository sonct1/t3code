import { describe, expect, it } from "vite-plus/test";
import {
  CANVAS_MAX_ZOOM,
  CANVAS_MIN_ZOOM,
  CANVAS_MOBILE_MIN_ZOOM,
  CARD_H,
  CARD_W,
  FRAME_GAP_X,
  FRAME_PAD_BOTTOM,
  FRAME_PAD_TOP,
  FRAME_PAD_X,
  ISLAND_GAP_X,
  SUBSCRIPTIONS_FRAME_ID,
  applyCanvasPinchCamera,
  applyCanvasWheelCamera,
  computeCanvasLayout,
  pickPriorityFrame,
  rectsIntersect,
  resolveFrameCollisions,
  type CanvasCamera,
  type Rect,
} from "./canvasLayout";
import type { CustomThreadItem } from "./types";

const BASE_CAMERA: CanvasCamera = { x: 100, y: 200, zoom: 1 };

describe("applyCanvasWheelCamera", () => {
  it("pans in 2D (horizontal, vertical, diagonal) on two-finger touchpad swipes", () => {
    const next = applyCanvasWheelCamera(BASE_CAMERA, {
      deltaX: 42,
      deltaY: -18,
      deltaMode: 0,
      ctrlKey: false,
      metaKey: false,
      shiftKey: false,
      cursorX: 400,
      cursorY: 300,
      viewportHeight: 900,
    });

    expect(next).toEqual({ x: 58, y: 218, zoom: 1 });
  });

  it("pans horizontally when Shift is held with vertical-only wheel input", () => {
    const next = applyCanvasWheelCamera(BASE_CAMERA, {
      deltaX: 0,
      deltaY: 60,
      deltaMode: 0,
      ctrlKey: false,
      metaKey: false,
      shiftKey: true,
      cursorX: 400,
      cursorY: 300,
      viewportHeight: 900,
    });

    expect(next).toEqual({ x: 40, y: 200, zoom: 1 });
  });

  it("zooms toward cursor on trackpad pinch (ctrlKey) while keeping world point fixed", () => {
    const cursorX = 500;
    const cursorY = 350;
    const worldBeforeX = (cursorX - BASE_CAMERA.x) / BASE_CAMERA.zoom;
    const worldBeforeY = (cursorY - BASE_CAMERA.y) / BASE_CAMERA.zoom;

    const zoomedIn = applyCanvasWheelCamera(BASE_CAMERA, {
      deltaX: 0,
      deltaY: -30,
      deltaMode: 0,
      ctrlKey: true,
      metaKey: false,
      shiftKey: false,
      cursorX,
      cursorY,
      viewportHeight: 900,
    });

    expect(zoomedIn.zoom).toBeGreaterThan(BASE_CAMERA.zoom);
    expect((cursorX - zoomedIn.x) / zoomedIn.zoom).toBeCloseTo(worldBeforeX, 6);
    expect((cursorY - zoomedIn.y) / zoomedIn.zoom).toBeCloseTo(worldBeforeY, 6);

    const zoomedOut = applyCanvasWheelCamera(zoomedIn, {
      deltaX: 0,
      deltaY: 30,
      deltaMode: 0,
      ctrlKey: true,
      metaKey: false,
      shiftKey: false,
      cursorX,
      cursorY,
      viewportHeight: 900,
    });

    expect(zoomedOut.zoom).toBeCloseTo(BASE_CAMERA.zoom, 6);
  });

  it("scales DOM_DELTA_LINE (deltaMode=1) wheel events into pixels", () => {
    const next = applyCanvasWheelCamera(BASE_CAMERA, {
      deltaX: 2,
      deltaY: 3,
      deltaMode: 1,
      ctrlKey: false,
      metaKey: false,
      shiftKey: false,
      cursorX: 400,
      cursorY: 300,
      viewportHeight: 900,
    });

    expect(next).toEqual({ x: 68, y: 152, zoom: 1 });
  });

  it("clamps zoom within CANVAS_MIN_ZOOM and CANVAS_MAX_ZOOM", () => {
    const maxZoom = applyCanvasWheelCamera(
      { x: 0, y: 0, zoom: CANVAS_MAX_ZOOM },
      {
        deltaX: 0,
        deltaY: -100,
        deltaMode: 0,
        ctrlKey: true,
        metaKey: false,
        shiftKey: false,
        cursorX: 200,
        cursorY: 200,
        viewportHeight: 900,
      },
    );
    expect(maxZoom.zoom).toBe(CANVAS_MAX_ZOOM);

    const minZoom = applyCanvasWheelCamera(
      { x: 0, y: 0, zoom: CANVAS_MIN_ZOOM },
      {
        deltaX: 0,
        deltaY: 100,
        deltaMode: 0,
        ctrlKey: true,
        metaKey: false,
        shiftKey: false,
        cursorX: 200,
        cursorY: 200,
        viewportHeight: 900,
      },
    );
    expect(minZoom.zoom).toBe(CANVAS_MIN_ZOOM);
  });
});

describe("computeCanvasLayout empty groups", () => {
  it("renders a drop-ready empty group frame only for explicitly included empty groups", () => {
    const res = computeCanvasLayout({
      mode: "groups",
      visibleThreads: [],
      groups: [
        { id: "g-new", name: "Launch Sprint", color: "#0284c7", icon: "rocket", memberThreadKeys: [] },
        { id: "g-hidden", name: "Old Quiet Group", color: "#64748b", memberThreadKeys: [] },
      ],
      environments: [],
      groupOfThread: new Map(),
      parentByThreadKey: {},
      threadLinks: [],
      pinnedSpots: {},
      collapsedFrames: {},
      includeEmptyGroupIds: new Set(["g-new"]),
    });

    expect(res.frames).toHaveLength(1);
    const frame = res.frames[0]!;
    expect(frame.groupId).toBe("g-new");
    expect(frame.title).toBe("Launch Sprint");
    expect(frame.subtitle).toBe("empty group");
    expect(frame.threadKeys).toEqual([]);
    expect(frame.rect.w).toBe(CARD_W + FRAME_PAD_X * 2);
    expect(frame.rect.h).toBe(CARD_H + FRAME_PAD_TOP + FRAME_PAD_BOTTOM);
  });
});

function makeThread(id: string, title = id): CustomThreadItem {
  return {
    key: `env-1:${id}`,
    id,
    environmentId: "env-1",
    environmentLabel: "Local",
    deviceLabel: "Laptop",
    projectId: "proj-1",
    projectName: "t3code",
    title,
    branch: "main",
    status: "idle",
    pinned: false,
    hasPendingApproval: false,
    updatedAtMs: 1_700_000_000_000,
    nativeParentKey: null,
    isDemo: false,
  };
}

describe("dynamic districts / islands layout", () => {
  it("expands a district frame dynamically to contain attached terminals & previews in any direction", () => {
    const t1 = makeThread("t1", "Frontend");
    const t2 = makeThread("t2", "Backend");
    const groupOfThread = new Map([
      [t1.key, "g1"],
      [t2.key, "g2"],
    ]);
    const groups = [
      { id: "g1", name: "District A", color: "#38bdf8", memberThreadKeys: [t1.key] },
      { id: "g2", name: "District B", color: "#f59e0b", memberThreadKeys: [t2.key] },
    ];

    const base = computeCanvasLayout({
      mode: "groups",
      visibleThreads: [t1, t2],
      groups,
      environments: [],
      groupOfThread,
      parentByThreadKey: {},
      threadLinks: [],
      pinnedSpots: {},
      collapsedFrames: {},
    });

    // Attach a wide terminal to the right AND a preview to the left/above t1
    const attachedFootprints = new Map<string, Rect[]>([
      [
        t1.key,
        [
          { x: CARD_W + 30, y: 0, w: 560, h: 340 },
          { x: -240, y: -120, w: 220, h: 160 },
        ],
      ],
    ]);

    const expanded = computeCanvasLayout({
      mode: "groups",
      visibleThreads: [t1, t2],
      groups,
      environments: [],
      groupOfThread,
      parentByThreadKey: {},
      threadLinks: [],
      pinnedSpots: {},
      collapsedFrames: {},
      attachedFootprints,
    });

    const f1Base = base.frames.find((f) => f.groupId === "g1")!;
    const f1Exp = expanded.frames.find((f) => f.groupId === "g1")!;
    const f2Exp = expanded.frames.find((f) => f.groupId === "g2")!;
    const n1Exp = expanded.nodeByKey.get(t1.key)!;

    expect(f1Exp.attachedCount).toBe(2);
    expect(f1Exp.rect.w).toBeGreaterThan(f1Base.rect.w + 500);
    expect(f1Exp.rect.h).toBeGreaterThan(f1Base.rect.h + 200);
    // Negative left/up attached panel shifted node inside frame so nothing bleeds outside
    expect(n1Exp.rect.x - 240).toBeGreaterThanOrEqual(f1Exp.rect.x + FRAME_PAD_X - 1);
    expect(n1Exp.rect.y - 120).toBeGreaterThanOrEqual(f1Exp.rect.y + FRAME_PAD_TOP - 1);
    // District B was pushed aside cleanly with zero overlap
    expect(rectsIntersect(f1Exp.rect, f2Exp.rect)).toBe(false);
  });

  it("spreads districts further apart in islands mode than in compact mode", () => {
    const t1 = makeThread("t1");
    const t2 = makeThread("t2");
    const groupOfThread = new Map([
      [t1.key, "g1"],
      [t2.key, "g2"],
    ]);
    const groups = [
      { id: "g1", name: "Island One", color: "#38bdf8", memberThreadKeys: [t1.key] },
      { id: "g2", name: "Island Two", color: "#a78bfa", memberThreadKeys: [t2.key] },
    ];

    const compact = computeCanvasLayout({
      mode: "groups",
      mapSpread: "compact",
      visibleThreads: [t1, t2],
      groups,
      environments: [],
      groupOfThread,
      parentByThreadKey: {},
      threadLinks: [],
      pinnedSpots: {},
      collapsedFrames: {},
    });

    const islands = computeCanvasLayout({
      mode: "groups",
      mapSpread: "islands",
      visibleThreads: [t1, t2],
      groups,
      environments: [],
      groupOfThread,
      parentByThreadKey: {},
      threadLinks: [],
      pinnedSpots: {},
      collapsedFrames: {},
    });

    const compactGap = islands.frames.length === 2
      ? compact.frames[1]!.rect.x - (compact.frames[0]!.rect.x + compact.frames[0]!.rect.w)
      : 0;
    const islandGap = islands.frames[1]!.rect.x - (islands.frames[0]!.rect.x + islands.frames[0]!.rect.w);

    expect(compactGap).toBeGreaterThanOrEqual(FRAME_GAP_X);
    expect(islandGap).toBeGreaterThanOrEqual(ISLAND_GAP_X);
    expect(islandGap).toBeGreaterThan(compactGap);
  });

  it("honors custom framePositions & frameSizes and pushes colliding neighbors away", () => {
    const t1 = makeThread("t1");
    const t2 = makeThread("t2");
    const groupOfThread = new Map([
      [t1.key, "g1"],
      [t2.key, "g2"],
    ]);
    const groups = [
      { id: "g1", name: "District A", color: "#38bdf8", memberThreadKeys: [t1.key] },
      { id: "g2", name: "District B", color: "#34d399", memberThreadKeys: [t2.key] },
    ];

    const res = computeCanvasLayout({
      mode: "groups",
      mapSpread: "islands",
      visibleThreads: [t1, t2],
      groups,
      environments: [],
      groupOfThread,
      parentByThreadKey: {},
      threadLinks: [],
      pinnedSpots: {},
      collapsedFrames: {},
      framePositions: {
        "grp:g1": { x: -320, y: -180 },
        "grp:g2": { x: -300, y: -160 },
      },
      frameSizes: {
        "grp:g1": { w: 720, h: 480 },
      },
    });

    const f1 = res.frames.find((f) => f.id === "grp:g1")!;
    const f2 = res.frames.find((f) => f.id === "grp:g2")!;
    expect(f1.customPositioned).toBe(true);
    expect(f1.rect.w).toBeGreaterThanOrEqual(720);
    expect(f1.rect.h).toBeGreaterThanOrEqual(480);
    expect(rectsIntersect(f1.rect, f2.rect)).toBe(false);

    // Compact mode must ignore Islands custom positions & sizes and snap tightly together
    const compactRes = computeCanvasLayout({
      mode: "groups",
      mapSpread: "compact",
      visibleThreads: [t1, t2],
      groups,
      environments: [],
      groupOfThread,
      parentByThreadKey: {},
      threadLinks: [],
      pinnedSpots: {},
      collapsedFrames: {},
      framePositions: {
        "grp:g1": { x: -320, y: -180 },
        "grp:g2": { x: 1600, y: 900 },
      },
      frameSizes: {
        "grp:g1": { w: 720, h: 480 },
      },
    });
    const cf1 = compactRes.frames.find((f) => f.id === "grp:g1")!;
    const cf2 = compactRes.frames.find((f) => f.id === "grp:g2")!;
    expect(cf1.customPositioned).toBe(false);
    expect(cf2.customPositioned).toBe(false);
    expect(cf1.rect.w).toBeLessThan(720);
    expect(cf2.rect.x - (cf1.rect.x + cf1.rect.w)).toBe(FRAME_GAP_X);
  });

  it("resolveFrameCollisions keeps pinned frames stationary while separating overlapping neighbors", () => {
    const rects: Rect[] = [
      { x: 0, y: 0, w: 400, h: 300 },
      { x: 100, y: 50, w: 400, h: 300 },
    ];
    const resolved = resolveFrameCollisions(rects, new Set([0]), 60, 60);
    // Pinned index 0 did not move
    expect(resolved[0]).toEqual(rects[0]);
    // Neighbor was pushed cleanly outside with at least 60px gap
    expect(rectsIntersect(resolved[0]!, resolved[1]!)).toBe(false);
  });
});

describe("applyCanvasPinchCamera", () => {
  it("zooms around the pinch midpoint while simultaneously panning smoothly", () => {
    const start: CanvasCamera = { x: 40, y: 80, zoom: 1 };
    const worldBeforeX = (200 - start.x) / start.zoom;
    const worldBeforeY = (300 - start.y) / start.zoom;

    const next = applyCanvasPinchCamera(start, {
      prevMidX: 200,
      prevMidY: 300,
      nextMidX: 230,
      nextMidY: 280,
      prevDistance: 100,
      nextDistance: 150,
    });

    expect(next.zoom).toBeCloseTo(1.5, 6);
    // The world coordinate previously under (200, 300) is now anchored under (230, 280)
    expect((230 - next.x) / next.zoom).toBeCloseTo(worldBeforeX, 6);
    expect((280 - next.y) / next.zoom).toBeCloseTo(worldBeforeY, 6);
  });

  it("clamps pinch zoom within mobile min and max bounds", () => {
    const zoomedOut = applyCanvasPinchCamera(
      { x: 0, y: 0, zoom: 0.3 },
      {
        prevMidX: 180,
        prevMidY: 240,
        nextMidX: 180,
        nextMidY: 240,
        prevDistance: 200,
        nextDistance: 40,
      },
    );
    expect(zoomedOut.zoom).toBe(CANVAS_MOBILE_MIN_ZOOM);

    const zoomedIn = applyCanvasPinchCamera(
      { x: 0, y: 0, zoom: 1.8 },
      {
        prevMidX: 180,
        prevMidY: 240,
        nextMidX: 180,
        nextMidY: 240,
        prevDistance: 100,
        nextDistance: 260,
      },
    );
    expect(zoomedIn.zoom).toBe(CANVAS_MAX_ZOOM);
  });

  it("pans without zooming when finger distance is tiny (< 8px)", () => {
    const next = applyCanvasPinchCamera(
      { x: 50, y: 60, zoom: 0.8 },
      {
        prevMidX: 100,
        prevMidY: 120,
        nextMidX: 135,
        nextMidY: 145,
        prevDistance: 4,
        nextDistance: 20,
      },
    );
    expect(next.zoom).toBe(0.8);
    expect(next.x).toBeCloseTo(85, 6);
    expect(next.y).toBeCloseTo(85, 6);
  });
});

describe("mobileCompact adaptive islands, quiet folding & priority focus", () => {
  it("uses adaptive 1/2/3-column grids on mobileCompact so 13+ thread islands stay compact and balanced", () => {
    const makeBatch = (n: number) =>
      Array.from({ length: n }, (_, i) => ({
        ...makeThread(`t${i + 1}`, `Thread ${i + 1}`),
        updatedAtMs: 1_700_000_000_000 + i * 1000,
      }));

    const run = (n: number, mobileCompact: boolean, foldedQuietFrames?: ReadonlySet<string>) => {
      const threads = makeBatch(n);
      return computeCanvasLayout({
        mode: "groups",
        arrangement: "auto",
        visibleThreads: threads,
        groups: [{ id: "g1", name: "Random Thoughts", color: "#38bdf8", memberThreadKeys: threads.map((t) => t.key) }],
        environments: [],
        groupOfThread: new Map(threads.map((t) => [t.key, "g1"] as const)),
        parentByThreadKey: {},
        threadLinks: [],
        pinnedSpots: {},
        collapsedFrames: {},
        mobileCompact,
        ...(foldedQuietFrames ? { foldedQuietFrames } : {}),
      });
    };

    // 4 threads -> 1 column on mobile (fits at 100% zoom) vs 2 columns on desktop
    const desktop4 = run(4, false);
    const mobile4 = run(4, true);
    expect(desktop4.frames[0]!.rect.w).toBeGreaterThan(CARD_W * 2);
    expect(mobile4.frames[0]!.rect.w).toBe(CARD_W + FRAME_PAD_X * 2);
    expect(new Set(mobile4.nodes.map((n) => n.rect.x)).size).toBe(1);

    // 8 threads -> 2 columns on mobile
    const mobile8 = run(8, true);
    expect(new Set(mobile8.nodes.map((n) => n.rect.x)).size).toBe(2);

    // 13 threads -> 3 columns on mobile (balanced cluster, NOT a 1,750px vertical noodle!)
    const mobile13 = run(13, true);
    expect(new Set(mobile13.nodes.map((n) => n.rect.x)).size).toBe(3);
    expect(mobile13.frames[0]!.rect.h).toBeLessThan(800);
    expect(mobile13.frames[0]!.totalThreadCount).toBe(13);
    expect(mobile13.frames[0]!.quietFoldableCount).toBe(9);
    expect(mobile13.frames[0]!.foldedQuietCount).toBe(0);

    // Folding quiet threads on the 13-thread island keeps top 4 active & collapses to 1 column
    const mobile13Folded = run(13, true, new Set(["grp:g1"]));
    expect(mobile13Folded.nodes).toHaveLength(4);
    expect(mobile13Folded.frames[0]!.totalThreadCount).toBe(13);
    expect(mobile13Folded.frames[0]!.foldedQuietCount).toBe(9);
    expect(new Set(mobile13Folded.nodes.map((n) => n.rect.x)).size).toBe(1);
  });

  it("pickPriorityFrame prefers districts with pending approvals, then working, then most recent", () => {
    const idleOld = { ...makeThread("t1", "Idle Old"), updatedAtMs: 1000 };
    const workingThread = { ...makeThread("t2", "Working"), status: "working" as const, updatedAtMs: 2000 };
    const approvalThread = {
      ...makeThread("t3", "Needs Approval"),
      hasPendingApproval: true,
      updatedAtMs: 500,
    };
    const groups = [
      { id: "g1", name: "Quiet", color: "#64748b", memberThreadKeys: [idleOld.key] },
      { id: "g2", name: "Active", color: "#10b981", memberThreadKeys: [workingThread.key] },
      { id: "g3", name: "Urgent", color: "#f59e0b", memberThreadKeys: [approvalThread.key] },
    ];
    const groupOfThread = new Map([
      [idleOld.key, "g1"],
      [workingThread.key, "g2"],
      [approvalThread.key, "g3"],
    ]);

    const res = computeCanvasLayout({
      mode: "groups",
      visibleThreads: [idleOld, workingThread, approvalThread],
      groups,
      environments: [],
      groupOfThread,
      parentByThreadKey: {},
      threadLinks: [],
      pinnedSpots: {},
      collapsedFrames: {},
      mobileCompact: true,
    });

    expect(pickPriorityFrame(res.frames, res.nodeByKey)?.id).toBe("grp:g3");

    // Without approvals, working district wins over idle
    const res2 = computeCanvasLayout({
      mode: "groups",
      visibleThreads: [idleOld, workingThread],
      groups: groups.slice(0, 2),
      environments: [],
      groupOfThread,
      parentByThreadKey: {},
      threadLinks: [],
      pinnedSpots: {},
      collapsedFrames: {},
      mobileCompact: true,
    });
    expect(pickPriorityFrame(res2.frames, res2.nodeByKey)?.id).toBe("grp:g2");
  });

  it("includes Subscriptions as a first-class collision-free island without overriding thread priority focus", () => {
    const t1 = makeThread("t1", "Alpha");
    const res = computeCanvasLayout({
      mode: "groups",
      mapSpread: "islands",
      visibleThreads: [t1],
      groups: [{ id: "g1", name: "Main", color: "#38bdf8", memberThreadKeys: [t1.key] }],
      environments: [],
      groupOfThread: new Map([[t1.key, "g1"]]),
      parentByThreadKey: {},
      threadLinks: [],
      pinnedSpots: {},
      collapsedFrames: {},
      mobileCompact: true,
      includeSubscriptionsIsland: true,
      subscriptionsSubtitle: "42% left",
      subscriptionsColor: "#f59e0b",
    });

    const sub = res.frames.find((f) => f.id === SUBSCRIPTIONS_FRAME_ID);
    const main = res.frames.find((f) => f.id === "grp:g1");
    expect(sub).toBeDefined();
    expect(main).toBeDefined();
    expect(sub!.kind).toBe("subscriptions");
    expect(sub!.title).toBe("Subscriptions");
    expect(sub!.subtitle).toBe("42% left");
    expect(sub!.color).toBe("#f59e0b");
    expect(rectsIntersect(sub!.rect, main!.rect)).toBe(false);
    // Priority focus still picks the thread district ahead of the Subscriptions island
    expect(pickPriorityFrame(res.frames, res.nodeByKey)?.id).toBe("grp:g1");
  });
});
