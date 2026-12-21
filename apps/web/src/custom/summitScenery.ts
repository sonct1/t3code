/**
 * Paints the Summit ridgelines once per palette and publishes the image as `--summit-scene` on
 * <html>, so stock surfaces can show it through CSS without the overlay touching their markup.
 */

const SCENE_WIDTH = 1600;
const SCENE_HEIGHT = 500;
const PEAK_COUNT = 6;
const NOISE_SIZE = 4096;

export type Rgb = readonly [number, number, number];

function createRandom(seed: number): () => number {
  let state = seed;
  return () => {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

/**
 * Six ridgelines, back to front, as a y position per column. The profile dips in the middle so
 * the composer and the recents list sit over open sky.
 */
export function buildRidgelines(width: number, height: number, seed = 55): Float32Array[] {
  const random = createRandom(seed);
  const noise = Float32Array.from({ length: NOISE_SIZE }, () => random() - 0.5);
  const sample = (position: number) => {
    const cell = Math.floor(position);
    const fraction = position - cell;
    const mask = NOISE_SIZE - 1;
    return noise[cell & mask]! * (1 - fraction) + noise[(cell + 1) & mask]! * fraction;
  };
  // The profile is tuned on a 2400 x 760 plate; scale it to whatever is asked for.
  const scaleX = 2400 / width;
  const scaleY = height / 760;
  return Array.from({ length: PEAK_COUNT }, (_, layer) => {
    const ridge = new Float32Array(width);
    for (let x = 0; x < width; x++) {
      const u = x / width;
      const offset = x * scaleX + layer * 3201;
      let y =
        63 +
        layer * 74 +
        Math.sin(13 * u + layer * 2) * 43 +
        (465 - 51 * layer) * Math.pow(Math.sin(Math.PI * u), 1.45);
      for (let step = 420; step > 1; step *= 0.48) y += step * 0.45 * sample(offset / step);
      ridge[x] = y * scaleY;
    }
    return ridge;
  });
}

/** Fills an RGBA buffer. Kept free of the DOM so the drawing can be tested and stays fast. */
export function paintScene(
  width: number,
  height: number,
  peaks: readonly Rgb[],
  options: { readonly dark: boolean; readonly seed?: number },
): Uint8ClampedArray<ArrayBuffer> {
  const pixels = new Uint8ClampedArray(width * height * 4);
  const ridges = buildRidgelines(width, height, options.seed);
  const random = createRandom((options.seed ?? 55) + 1);
  const lightStrength = options.dark ? 0.2 : 0.48;
  const darkStrength = options.dark ? 0.34 : 0.22;

  ridges.forEach((ridge, layer) => {
    const [r, g, b] = peaks[layer]!;
    const isBack = layer === 0;
    for (let x = 0; x < width; x++) {
      const top = ridge[x]!;
      // Broad bands that read as gullies running down the face.
      const gully = Math.sin(x / 23 + layer * 1.7) * 0.32 + Math.sin(x / 61 + layer * 0.6) * 0.42;
      for (let y = Math.max(0, Math.floor(top) - 10); y < height; y++) {
        const depth = y - top;
        const index = (y * width + x) * 4;
        if (depth < 0) {
          // Loose grains above the crest soften the edge.
          if (random() < 0.16 * Math.exp(depth / 3.2)) {
            pixels[index] = r;
            pixels[index + 1] = g;
            pixels[index + 2] = b;
            pixels[index + 3] = Math.max(pixels[index + 3]!, isBack ? 190 : 255);
          }
          continue;
        }
        let red = r;
        let green = g;
        let blue = b;
        const slope = gully + Math.sin((x + depth * 0.55) / 17) * 0.22;
        if (random() < 0.62 * Math.exp(-depth / 105)) {
          const lit = slope + random() * 0.95 > depth / 170;
          const target = lit ? 255 : 0;
          const amount = lit ? lightStrength * random() : darkStrength * random();
          const tint = lit ? (options.dark ? 200 : 255) : 60;
          red += ((lit ? tint : target) - red) * amount;
          green += ((lit ? tint + (options.dark ? 20 : 0) : 20) - green) * amount;
          blue += ((lit ? 255 : 150) - blue) * amount;
        }
        pixels[index] = red;
        pixels[index + 1] = green;
        pixels[index + 2] = blue;
        pixels[index + 3] = 255;
      }
    }
  });
  return pixels;
}

function readPeakColors(context: CanvasRenderingContext2D): Rgb[] {
  // color-mix() and oklch() resolve only on an element, and a 1px paint turns either into RGB.
  const probe = document.createElement("span");
  probe.hidden = true;
  document.body.append(probe);
  try {
    return Array.from({ length: PEAK_COUNT }, (_, index) => {
      probe.style.color = `var(--summit-peak-${index + 1})`;
      context.clearRect(0, 0, 1, 1);
      context.fillStyle = getComputedStyle(probe).color;
      context.fillRect(0, 0, 1, 1);
      const [r = 0, g = 0, b = 0] = context.getImageData(0, 0, 1, 1).data;
      return [r, g, b] as const;
    });
  } finally {
    probe.remove();
  }
}

const sceneUrlByPalette = new Map<string, string>();
let latestRequest = 0;

/** Repaints for the current palette, or reuses the cached image when the palette is known. */
export async function publishScenery(): Promise<void> {
  const request = ++latestRequest;
  const root = document.documentElement;
  const canvas = document.createElement("canvas");
  canvas.width = SCENE_WIDTH;
  canvas.height = SCENE_HEIGHT;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) return;
  const dark = root.classList.contains("dark");
  const peaks = readPeakColors(context);
  const key = `${dark}:${peaks.join("|")}`;
  let url = sceneUrlByPalette.get(key);
  if (!url) {
    const pixels = paintScene(SCENE_WIDTH, SCENE_HEIGHT, peaks, { dark });
    context.putImageData(new ImageData(pixels, SCENE_WIDTH, SCENE_HEIGHT), 0, 0);
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, "image/webp", 0.86),
    );
    if (!blob) return;
    url = URL.createObjectURL(blob);
    sceneUrlByPalette.set(key, url);
  }
  // A theme change while encoding already asked for a newer scene.
  if (request === latestRequest) root.style.setProperty("--summit-scene", `url("${url}")`);
}

export function clearScenery(): void {
  latestRequest++;
  document.documentElement.style.removeProperty("--summit-scene");
}
