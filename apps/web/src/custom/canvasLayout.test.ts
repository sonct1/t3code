import { describe, expect, it } from "vite-plus/test";
import {
  CANVAS_MAX_ZOOM,
  CANVAS_MIN_ZOOM,
  CARD_H,
  CARD_W,
  FRAME_PAD_BOTTOM,
  FRAME_PAD_TOP,
  FRAME_PAD_X,
  applyCanvasWheelCamera,
  computeCanvasLayout,
  type CanvasCamera,
} from "./canvasLayout";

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
