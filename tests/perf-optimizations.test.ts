import { describe, expect, it, afterEach } from 'vitest';
import { ROOMS } from '../src/core/rules';
import { hasRoomDiorama, renderRoomDiorama } from '../src/ui/roomDioramas';
import { FrameTaskQueue } from '../src/ui/prefs';
import { rasterizePixelArt } from '../src/visuals/PixelWaterTextures';
import {
  TitleParallaxBackdrop,
  disposeSharedBackdropAssets,
  getSharedBackdropInitCount,
} from '../src/visuals/TitleParallaxBackdrop';
import { buildGammaLut, cleanSpriteRgbaInPlace } from '../src/ui/TitleSplashAnimator';
import { getRainTable, noise01 } from '../src/visuals/Storm';
import { PixelSplash } from '../src/visuals/PixelSplash';

describe('2D performance optimizations', () => {
  afterEach(() => {
    disposeSharedBackdropAssets();
  });

  it('rasterizePixelArt produces exact 2x2 pixel blocks, wrapX, and source-over alpha blending', () => {
    const out = rasterizePixelArt(4, 3, 2, true, (setPx) => {
      // Negative x wraps to x = 3
      setPx(-1, 0, '#ff8040', 1);
      // Out-of-bounds y is ignored
      setPx(0, -1, '#ffffff', 1);
      setPx(0, 3, '#ffffff', 1);
      // Translucent pixel composited over another translucent pixel
      setPx(1, 1, '#0000ff', 0.5);
      setPx(1, 1, '#ff0000', 0.5);
    });

    expect(out.width).toBe(8);
    expect(out.height).toBe(6);

    // Check 2x2 block at logical (3, 0) -> output pixels (6..7, 0..1)
    for (let y = 0; y < 2; y++) {
      for (let x = 6; x < 8; x++) {
        const i = (y * out.width + x) * 4;
        expect([out.data[i], out.data[i + 1], out.data[i + 2], out.data[i + 3]]).toEqual([255, 128, 64, 255]);
      }
    }

    // Check source-over blend at logical (1, 1) -> output pixel (2, 2)
    // sa = 128/255, da = 128/255 -> outA ≈ 0.751, red ≈ 170, blue ≈ 85
    const bi = (2 * out.width + 2) * 4;
    expect(out.data[bi]).toBeGreaterThan(165);
    expect(out.data[bi]).toBeLessThan(175);
    expect(out.data[bi + 1]).toBe(0);
    expect(out.data[bi + 2]).toBeGreaterThan(80);
    expect(out.data[bi + 2]).toBeLessThan(90);
    expect(out.data[bi + 3]).toBeGreaterThan(188);
    expect(out.data[bi + 3]).toBeLessThan(196);
  });

  it('cleanSpriteRgbaInPlace matches exact Math.pow(0.93) output bit-for-bit', () => {
    const lut = buildGammaLut(0.93);
    for (let v = 0; v < 256; v++) {
      expect(lut[v]).toBe(Math.min(255, Math.round(255 * Math.pow(v / 255, 0.93))));
    }

    // 4 test pixels: fringe transparent, dark outline (luma <= 26), midtone, bright highlight
    const input = new Uint8ClampedArray([
      120, 140, 160, 114, // alpha < 115 -> cleared to 0
      20, 20, 20, 200, // dark outline (luma = 20 <= 26) -> RGB preserved, alpha -> 255
      80, 150, 220, 115, // boundary alpha >= 115 -> gamma lifted, alpha -> 255
      255, 100, 10, 255, // bright highlight -> gamma lifted, alpha -> 255
    ]);
    const expected = new Uint8ClampedArray(input);
    for (let i = 0; i < expected.length; i += 4) {
      if (expected[i + 3] < 115) {
        expected[i + 3] = 0;
        continue;
      }
      const luma = 0.299 * expected[i] + 0.587 * expected[i + 1] + 0.114 * expected[i + 2];
      if (luma > 26) {
        expected[i] = Math.min(255, Math.round(255 * Math.pow(expected[i] / 255, 0.93)));
        expected[i + 1] = Math.min(255, Math.round(255 * Math.pow(expected[i + 1] / 255, 0.93)));
        expected[i + 2] = Math.min(255, Math.round(255 * Math.pow(expected[i + 2] / 255, 0.93)));
      }
      expected[i + 3] = 255;
    }

    cleanSpriteRgbaInPlace(input);
    expect(Array.from(input)).toEqual(Array.from(expected));
  });

  it('TitleParallaxBackdrop shares one ocean image cache across all scene instances', () => {
    const origImage = globalThis.Image;
    let createdImages = 0;
    class MockImage {
      public src = '';
      public onload: (() => void) | null = null;
      constructor() {
        createdImages++;
      }
    }
    (globalThis as unknown as { Image: typeof MockImage }).Image = MockImage;
    try {
      const beforeInits = getSharedBackdropInitCount();
      const b1 = new TitleParallaxBackdrop();
      const b2 = new TitleParallaxBackdrop();
      const b3 = new TitleParallaxBackdrop();
      const b4 = new TitleParallaxBackdrop();
      expect([b1, b2, b3, b4].length).toBe(4);
      // Only 1 shared init (5 images), not 4x (20 images)
      expect(getSharedBackdropInitCount() - beforeInits).toBe(1);
      expect(createdImages).toBe(5);
    } finally {
      (globalThis as unknown as { Image: typeof Image }).Image = origImage;
    }
  });

  it('FrameTaskQueue runs tasks in FIFO order and stops cleanly on dispose()', async () => {
    const order: number[] = [];
    const q = new FrameTaskQueue(100);
    q.enqueue(() => order.push(1));
    q.enqueue(() => order.push(2));
    q.enqueue(() => order.push(3));

    await new Promise((r) => setTimeout(r, 30));
    expect(order).toEqual([1, 2, 3]);
    expect(q.pending).toBe(0);

    // Disposed queue drops queued tasks without running them
    const q2 = new FrameTaskQueue(100);
    let ran = false;
    q2.enqueue(() => {
      ran = true;
    });
    q2.dispose();
    await new Promise((r) => setTimeout(r, 30));
    expect(ran).toBe(false);
    expect(q2.pending).toBe(0);
  });

  it('every room in ROOMS is backed by a multi-layer diorama with decoding="async" images', () => {
    for (const r of ROOMS) {
      expect(hasRoomDiorama(r.id)).toBe(true);
      const html = renderRoomDiorama(r.id);
      expect(html).toContain('rstage');
      expect(html).toContain(`assets/rooms/${r.id}/bg.webp`);
      const imgTags = html.match(/<img\b[^>]*>/g) ?? [];
      expect(imgTags.length).toBeGreaterThan(0);
      for (const tag of imgTags) {
        expect(tag).toContain('decoding="async"');
      }
    }
  });

  it('Storm getRainTable caches deterministic Float32Array parameters matching noise01', () => {
    const t1 = getRainTable(0, 64);
    const t2 = getRainTable(0, 32);
    // Smaller request reuses the already-built table without reallocation
    expect(t2).toBe(t1);
    expect(t1.length).toBeGreaterThanOrEqual(64 * 4);
    // Spot-check drop 5 against exact noise01 values
    const seed = 5;
    expect(t1[seed * 4]).toBeCloseTo(560 + noise01(seed) * 260, 3);
    expect(t1[seed * 4 + 1]).toBeCloseTo(9 + noise01(seed + 400) * 7, 3);
    expect(t1[seed * 4 + 2]).toBeCloseTo(noise01(seed + 200), 5);
    expect(t1[seed * 4 + 3]).toBeCloseTo(noise01(seed + 100), 5);
  });

  it('PixelSplash in-place compaction steps droplets cleanly and clears to inactive once expired', () => {
    const splash = new PixelSplash();
    splash.spawn(100, 200, 1, 0.2);
    expect(splash.active).toBe(true);
    const noop = () => undefined;
    const mockCtx = {
      save: noop,
      restore: noop,
      fillRect: noop,
      imageSmoothingEnabled: false,
      globalAlpha: 1,
      fillStyle: '',
    } as unknown as CanvasRenderingContext2D;
    for (let i = 0; i < 120; i++) {
      splash.step(mockCtx, 0.05);
    }
    expect(splash.active).toBe(false);
  });
});
