export interface SharedPixelWaterAssets {
  cloudBankA: HTMLCanvasElement;
  cloudBankB: HTMLCanvasElement;
  cloudBankC: HTMLCanvasElement;
  icebergsFar: HTMLCanvasElement;
  icebergsNear: HTMLCanvasElement;
  aurora: HTMLCanvasElement;
}

let cachedAssets: SharedPixelWaterAssets | null = null;
let cachedFunnelPuffs: HTMLCanvasElement[] | null = null;

const hexCache = new Map<string, readonly [number, number, number]>();

function parseHexRgb(hex: string): readonly [number, number, number] {
  let rgb = hexCache.get(hex);
  if (rgb) return rgb;
  const n = parseInt(hex.slice(1), 16);
  rgb = [(n >> 16) & 255, (n >> 8) & 255, n & 255] as const;
  hexCache.set(hex, rgb);
  return rgb;
}

/**
 * Pure pixel-art rasterizer writing directly into a flat RGBA `Uint8ClampedArray` at `scale`×
 * resolution (zero intermediate low-res canvas, zero per-pixel `fillStyle`/`fillRect` calls).
 * Exact `source-over` alpha compositing is preserved if a pixel is ever written more than once.
 */
export function rasterizePixelArt(
  logicalW: number,
  logicalH: number,
  scale: number,
  wrapX: boolean,
  paintFn: (
    setPx: (x: number, y: number, hex: string, alpha?: number) => void,
    w: number,
    h: number,
  ) => void,
): { width: number; height: number; data: Uint8ClampedArray } {
  const outW = logicalW * scale;
  const outH = logicalH * scale;
  const data = new Uint8ClampedArray(outW * outH * 4);

  paintFn(
    (x, y, hex, alpha = 1) => {
      const iy = Math.floor(y);
      if (iy < 0 || iy >= logicalH) return;
      let px = Math.floor(x);
      if (wrapX) {
        px = ((px % logicalW) + logicalW) % logicalW;
      } else if (px < 0 || px >= logicalW) {
        return;
      }
      if (alpha <= 0) return;
      const aClamped = alpha >= 1 ? 1 : alpha;
      const aByte = Math.round(aClamped * 255);
      if (aByte <= 0) return;

      const [sr, sg, sb] = parseHexRgb(hex);
      const baseX = px * scale;
      const baseY = iy * scale;

      for (let sy = 0; sy < scale; sy++) {
        const rowOff = (baseY + sy) * outW;
        for (let sx = 0; sx < scale; sx++) {
          const i = (rowOff + baseX + sx) * 4;
          const daByte = data[i + 3];
          if (daByte === 0 || aByte === 255) {
            data[i] = sr;
            data[i + 1] = sg;
            data[i + 2] = sb;
            data[i + 3] = aByte;
          } else {
            const sa = aByte / 255;
            const da = daByte / 255;
            const outA = sa + da * (1 - sa);
            const inv = 1 / outA;
            data[i] = Math.round((sr * sa + data[i] * da * (1 - sa)) * inv);
            data[i + 1] = Math.round((sg * sa + data[i + 1] * da * (1 - sa)) * inv);
            data[i + 2] = Math.round((sb * sa + data[i + 2] * da * (1 - sa)) * inv);
            data[i + 3] = Math.round(outA * 255);
          }
        }
      }
    },
    logicalW,
    logicalH,
  );

  return { width: outW, height: outH, data };
}

function createPixelArtCanvas(
  logicalW: number,
  logicalH: number,
  scale: number,
  wrapX: boolean,
  paintFn: (
    setPx: (x: number, y: number, hex: string, alpha?: number) => void,
    w: number,
    h: number,
  ) => void,
): HTMLCanvasElement {
  const { width, height, data } = rasterizePixelArt(logicalW, logicalH, scale, wrapX, paintFn);
  const out = document.createElement('canvas');
  out.width = width;
  out.height = height;
  const octx = out.getContext('2d')!;
  const imgData = octx.createImageData(width, height);
  imgData.data.set(data);
  octx.putImageData(imgData, 0, 0);
  return out;
}

interface CloudPuffSpec {
  cx: number;
  cy: number;
  rx: number;
  ry: number;
}

/**
 * Standalone Asymmetric Moonlit Cloud Formation (Non-Repeating Sprite!):
 * Tapered anvil tails on left/right so each formation floats organically in the sky
 * without ever forming a repeating scalloped wallpaper strip.
 */
function buildAsymmetricCloudSprite(
  logicalW: number,
  logicalH: number,
  puffs: CloudPuffSpec[],
  flatBaseY: number,
  moonFromRight: boolean,
): HTMLCanvasElement {
  return createPixelArtCanvas(logicalW, logicalH, 2, false, (setPx, w, h) => {
    // Precompute density grid once per cloud instead of re-evaluating 5× per pixel.
    const grid = new Float32Array(w * h);
    const invRx2 = puffs.map((p) => 1 / (p.rx * p.rx));
    const invRy2 = puffs.map((p) => 1 / (p.ry * p.ry));
    for (let y = 0; y < h; y++) {
      const row = y * w;
      const basePenalty = y > flatBaseY ? (y - flatBaseY) * 0.18 : 0;
      for (let x = 0; x < w; x++) {
        let maxD = -1;
        const billow =
          Math.sin(x * 0.14 + y * 0.09) * 0.04 + Math.cos(x * 0.27 - y * 0.12) * 0.025;
        for (let k = 0; k < puffs.length; k++) {
          const pf = puffs[k];
          const dx = x - pf.cx;
          const dy = y - pf.cy;
          const d = 1 - Math.sqrt(dx * dx * invRx2[k] + dy * dy * invRy2[k]) + billow;
          if (d > maxD) maxD = d;
        }
        if (basePenalty > 0) maxD -= basePenalty;
        const edgeDist = Math.min(x, w - 1 - x);
        if (edgeDist < 18) maxD -= (18 - edgeDist) * 0.06;
        grid[row + x] = maxD;
      }
    }

    const lightDx = moonFromRight ? 2 : -2;

    for (let y = 2; y < h - 2; y++) {
      const row = y * w;
      for (let x = 2; x < w - 2; x++) {
        const d = grid[row + x];
        if (d <= 0) continue;

        const dAbove1 = grid[(y - 1) * w + x];
        const dAbove2 = grid[(y - 2) * w + x];
        const dMoonSide = grid[(y - 1) * w + x + lightDx];
        const dBelow = grid[(y + 2) * w + x];

        if (dAbove1 <= 0 || (dMoonSide <= 0 && y < flatBaseY - 4)) {
          setPx(x, y, y < flatBaseY - 14 ? '#e0f2fe' : '#bae6fd', 0.92);
        } else if (dAbove2 <= 0.05 || dMoonSide <= 0.04) {
          setPx(x, y, '#7dd3fc', 0.86);
        } else if (dBelow <= 0.04 || y >= flatBaseY - 1) {
          setPx(x, y, '#09142e', 0.84);
        } else {
          const vShade = 1 - (y - 8) / Math.max(12, flatBaseY - 6) + d * 0.2;
          let col: string;
          if (vShade > 0.76) col = '#466da6';
          else if (vShade > 0.54) col = '#2d4c7d';
          else if (vShade > 0.32) col = '#1c335c';
          else col = '#102040';
          setPx(x, y, col, 0.86);
        }
      }
    }
  });
}

function buildIcebergLayerTile(variant: 'far' | 'near'): HTMLCanvasElement {
  const w = 360;
  const h = variant === 'far' ? 68 : 86;

  const formations =
    variant === 'far'
      ? [
          {
            pts: [
              [8, 64],
              [22, 36],
              [38, 30],
              [52, 16],
              [68, 28],
              [86, 26],
              [104, 46],
              [120, 64],
            ],
            ridgeX: 52,
          },
          {
            pts: [
              [236, 64],
              [254, 30],
              [274, 15],
              [292, 22],
              [310, 19],
              [328, 38],
              [346, 64],
            ],
            ridgeX: 274,
          },
        ]
      : [
          {
            pts: [
              [6, 82],
              [20, 48],
              [38, 22],
              [54, 10],
              [70, 28],
              [88, 24],
              [106, 50],
              [124, 82],
            ],
            ridgeX: 54,
          },
          {
            pts: [
              [246, 82],
              [262, 36],
              [282, 30],
              [300, 9],
              [318, 20],
              [336, 42],
              [352, 82],
            ],
            ridgeX: 300,
          },
        ];

  const sampleProfileY = (pts: number[][], px: number): number | null => {
    if (px < pts[0][0] || px > pts[pts.length - 1][0]) return null;
    for (let i = 0; i < pts.length - 1; i++) {
      const [x0, y0] = pts[i];
      const [x1, y1] = pts[i + 1];
      if (px >= x0 && px <= x1) {
        const u = (px - x0) / Math.max(1, x1 - x0);
        return Math.round(y0 + (y1 - y0) * u);
      }
    }
    return null;
  };

  return createPixelArtCanvas(w, h, 2, true, (setPx) => {
    const baseLine = h - 4;
    for (const fm of formations) {
      const xStart = fm.pts[0][0];
      const xEnd = fm.pts[fm.pts.length - 1][0];
      for (let x = xStart; x <= xEnd; x++) {
        const topY = sampleProfileY(fm.pts, x);
        if (topY === null || topY >= baseLine) continue;
        const facetShift = Math.round(Math.sin((x - fm.ridgeX) * 0.18) * 3);
        const divideX = fm.ridgeX + Math.round((topY - 12) * 0.14) + facetShift;

        for (let y = topY; y <= baseLine; y++) {
          const vFrac = (y - topY) / Math.max(1, baseLine - topY);
          const ridgeCurveX = divideX + Math.round(Math.sin((y - topY) * 0.16) * 2.5);
          const litSide = x <= ridgeCurveX;
          if (y <= topY + 1) {
            setPx(x, y, '#f0f9ff', 0.95);
          } else if (Math.abs(x - ridgeCurveX) <= 1) {
            setPx(x, y, '#bae6fd', 0.92);
          } else if (litSide) {
            const col = vFrac < 0.34 ? '#93c5fd' : vFrac < 0.68 ? '#60a5fa' : '#2563eb';
            setPx(x, y, col, 0.92);
          } else {
            const col = vFrac < 0.34 ? '#29508a' : vFrac < 0.68 ? '#193461' : '#0e1f40';
            setPx(x, y, col, 0.94);
          }
        }
      }
    }
  });
}

/**
 * Wide Seamless Silk Aurora Borealis Curtain (`960 x 192` output):
 * Flowing diagonal emerald-mint, cyan, and royal-violet luminosity folds with zero rectangular bars!
 */
function buildAuroraRibbonTile(): HTMLCanvasElement {
  return createPixelArtCanvas(480, 96, 2, true, (setPx, w, h) => {
    for (let x = 0; x < w; x++) {
      const u = (x / w) * Math.PI * 2;
      const baseY =
        44 +
        Math.sin(u) * 14 +
        Math.cos(u * 2 + 0.7) * 8 +
        Math.sin(u * 3 - 0.5) * 4;
      const height = 34 + Math.sin(u * 2 + 1.2) * 11 + Math.cos(u * 3) * 5;
      const foldShimmer = 0.52 + 0.48 * Math.pow(0.5 + 0.5 * Math.sin(u * 3 + 0.4), 1.4);

      const topY = Math.max(2, Math.round(baseY - height * 0.72));
      const botY = Math.min(h - 2, Math.round(baseY + height * 0.28));
      const span = Math.max(8, botY - topY);
      const hueMix = 0.5 + 0.5 * Math.sin(u + 0.4);

      for (let y = topY; y <= botY; y++) {
        const slantU = u + (y - baseY) * 0.008;
        const streak = 0.78 + 0.22 * Math.sin(slantU * 9);
        const v = (y - topY) / span;
        const bell = v < 0.72 ? Math.pow(v / 0.72, 1.6) : Math.pow((1 - v) / 0.28, 1.4);
        const alpha = bell * foldShimmer * streak * 0.32;
        if (alpha < 0.022) continue;

        let col: string;
        if (v > 0.62 && v < 0.84) {
          col = hueMix > 0.36 ? '#6ee7b7' : '#67e8f9';
        } else if (v > 0.38) {
          col = hueMix > 0.44 ? '#34d399' : '#22d3ee';
        } else {
          col = hueMix > 0.58 ? '#2dd4bf' : '#a855f7';
        }
        setPx(x, y, col, Math.round(alpha * 28) / 28);
      }
    }
  });
}

/**
 * 4 Volumetric Pixel-Art Funnel Steam Puff Stages:
 * Shaded moonlit silver-blue cloudlets that expand and dissipate smoothly in the wind!
 */
function buildFunnelSteamPuffs(): HTMLCanvasElement[] {
  const specs: Array<{ size: number; blobs: Array<{ x: number; y: number; r: number }> }> = [
    {
      size: 16,
      blobs: [
        { x: 8, y: 9, r: 4.6 },
        { x: 10, y: 7, r: 3.8 },
        { x: 6, y: 8, r: 3.4 },
      ],
    },
    {
      size: 22,
      blobs: [
        { x: 10, y: 12, r: 6.2 },
        { x: 14, y: 9, r: 5.2 },
        { x: 7, y: 10, r: 4.8 },
        { x: 12, y: 13, r: 4.5 },
      ],
    },
    {
      size: 28,
      blobs: [
        { x: 12, y: 15, r: 7.4 },
        { x: 18, y: 12, r: 6.5 },
        { x: 9, y: 12, r: 5.8 },
        { x: 15, y: 17, r: 5.6 },
      ],
    },
    {
      size: 34,
      blobs: [
        { x: 14, y: 18, r: 8.2 },
        { x: 22, y: 14, r: 7.4 },
        { x: 10, y: 15, r: 6.4 },
        { x: 19, y: 20, r: 6.2 },
      ],
    },
  ];

  return specs.map((sp, stageIdx) =>
    createPixelArtCanvas(sp.size, sp.size, 2, false, (setPx, w, h) => {
      const grid = new Float32Array(w * h);
      for (let y = 0; y < h; y++) {
        const row = y * w;
        for (let x = 0; x < w; x++) {
          let best = -1;
          for (const b of sp.blobs) {
            const d = 1 - Math.hypot(x - b.x, y - b.y) / b.r;
            if (d > best) best = d;
          }
          grid[row + x] = best;
        }
      }
      const baseAlpha = 0.88 - stageIdx * 0.13;
      for (let y = 1; y < h - 1; y++) {
        const row = y * w;
        for (let x = 1; x < w - 1; x++) {
          const d = grid[row + x];
          if (d <= 0) continue;
          const dTopRight = grid[(y - 1) * w + x + 1];
          const dBotLeft = grid[(y + 1) * w + x - 1];
          if (dTopRight <= 0.02) {
            setPx(x, y, '#e2e8f0', baseAlpha);
          } else if (dTopRight <= 0.22) {
            setPx(x, y, '#94a3b8', baseAlpha * 0.95);
          } else if (dBotLeft <= 0.08) {
            setPx(x, y, '#1e293b', baseAlpha * 0.82);
          } else {
            setPx(x, y, d > 0.35 ? '#64748b' : '#334155', baseAlpha * 0.9);
          }
        }
      }
    }),
  );
}

/** Shared procedural night-sky backdrop sprites (built once on first demand). */
export function getSharedPixelWaterAssets(): SharedPixelWaterAssets {
  if (cachedAssets) return cachedAssets;
  cachedAssets = {
    cloudBankA: buildAsymmetricCloudSprite(
      176,
      54,
      [
        { cx: 36, cy: 36, rx: 28, ry: 11 },
        { cx: 68, cy: 27, rx: 34, ry: 17 },
        { cx: 104, cy: 23, rx: 38, ry: 19 },
        { cx: 138, cy: 33, rx: 28, ry: 13 },
      ],
      41,
      true,
    ),
    cloudBankB: buildAsymmetricCloudSprite(
      210,
      58,
      [
        { cx: 40, cy: 39, rx: 30, ry: 11 },
        { cx: 78, cy: 31, rx: 36, ry: 16 },
        { cx: 118, cy: 22, rx: 42, ry: 20 },
        { cx: 156, cy: 29, rx: 34, ry: 16 },
        { cx: 184, cy: 38, rx: 22, ry: 10 },
      ],
      44,
      false,
    ),
    cloudBankC: buildAsymmetricCloudSprite(
      148,
      42,
      [
        { cx: 38, cy: 27, rx: 30, ry: 9 },
        { cx: 76, cy: 22, rx: 38, ry: 12 },
        { cx: 114, cy: 26, rx: 28, ry: 9 },
      ],
      31,
      false,
    ),
    icebergsFar: buildIcebergLayerTile('far'),
    icebergsNear: buildIcebergLayerTile('near'),
    aurora: buildAuroraRibbonTile(),
  };
  return cachedAssets;
}

/** Lazily built funnel steam puffs (only needed on the Title Screen). */
export function getSharedFunnelPuffs(): HTMLCanvasElement[] {
  if (!cachedFunnelPuffs) cachedFunnelPuffs = buildFunnelSteamPuffs();
  return cachedFunnelPuffs;
}

/** Release all cached offscreen procedural canvases (for clean teardown/tests). */
export function disposeSharedPixelWaterAssets(): void {
  if (cachedAssets) {
    for (const canvas of Object.values(cachedAssets)) {
      canvas.width = 0;
      canvas.height = 0;
    }
    cachedAssets = null;
  }
  if (cachedFunnelPuffs) {
    for (const canvas of cachedFunnelPuffs) {
      canvas.width = 0;
      canvas.height = 0;
    }
    cachedFunnelPuffs = null;
  }
}
