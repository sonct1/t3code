import { expect, it } from "vite-plus/test";
import { formatCacheHit } from "./tokenCache";

it("distinguishes high cumulative and last-turn hit rates", () => {
  expect(formatCacheHit(1_937_558, 1_932_331)).toBe("99.73%");
  expect(formatCacheHit(187_640, 187_394)).toBe("99.87%");
});

it("reserves 100% and 0% for exact hits and misses", () => {
  expect(formatCacheHit(100_000, 99_999)).toBe(">99.99%");
  expect(formatCacheHit(100_000, 1)).toBe("<0.01%");
  expect(formatCacheHit(100, 100)).toBe("100%");
  expect(formatCacheHit(100, 0)).toBe("0%");
});

it("does not infer hits from missing or inconsistent counts", () => {
  expect(formatCacheHit(0, 0)).toBeNull();
  expect(formatCacheHit(100, null)).toBeNull();
  expect(formatCacheHit(null, 10)).toBeNull();
  expect(formatCacheHit(50, 100)).toBeNull();
});
