import { describe, expect, it } from "vite-plus/test";

import { buildRidgelines, paintScene, type Rgb } from "./summitScenery";

const PEAKS: Rgb[] = [
  [229, 240, 255],
  [199, 221, 255],
  [145, 185, 250],
  [86, 139, 245],
  [37, 92, 222],
  [11, 56, 190],
];

describe("buildRidgelines", () => {
  it("leaves open sky in the middle for the composer", () => {
    for (const ridge of buildRidgelines(800, 250)) {
      const average = (from: number, to: number) =>
        ridge.slice(from, to).reduce((sum, y) => sum + y, 0) / (to - from);
      // y grows downwards, so a lower ridge has the larger value.
      expect(average(360, 440)).toBeGreaterThan(average(0, 80));
      expect(average(360, 440)).toBeGreaterThan(average(720, 800));
    }
  });

  it("is deterministic, so a cached scene matches a repaint", () => {
    expect(buildRidgelines(200, 80)).toEqual(buildRidgelines(200, 80));
  });
});

describe("paintScene", () => {
  it("keeps the sky transparent and the ground opaque", () => {
    const width = 400;
    const height = 125;
    const pixels = paintScene(width, height, PEAKS, { dark: false });
    const alphaAt = (x: number, y: number) => pixels[(y * width + x) * 4 + 3];
    expect(alphaAt(width / 2, 0)).toBe(0);
    for (const x of [0, width / 2, width - 1]) expect(alphaAt(x, height - 1)).toBe(255);
  });
});
