import Phaser from 'phaser';

export interface SharedPixelWaterAssets {
  cloudBankA: HTMLCanvasElement;
  cloudBankB: HTMLCanvasElement;
  cloudBankC: HTMLCanvasElement;
  icebergsFar: HTMLCanvasElement;
  icebergsNear: HTMLCanvasElement;
  aurora: HTMLCanvasElement;
  funnelPuffs: HTMLCanvasElement[];
  waterCaustics: HTMLCanvasElement;
  flotsamDuck: HTMLCanvasElement;
  flotsamRing: HTMLCanvasElement;
  roomWaterBody: HTMLCanvasElement;
  waterfallChute: HTMLCanvasElement;
}

let cachedAssets: SharedPixelWaterAssets | null = null;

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
  const low = document.createElement('canvas');
  low.width = logicalW;
  low.height = logicalH;
  const lctx = low.getContext('2d')!;
  lctx.imageSmoothingEnabled = false;

  paintFn(
    (x, y, hex, alpha = 1) => {
      if (y < 0 || y >= logicalH) return;
      let px = x;
      if (wrapX) {
        px = ((x % logicalW) + logicalW) % logicalW;
      } else if (x < 0 || x >= logicalW) {
        return;
      }
      lctx.globalAlpha = alpha;
      lctx.fillStyle = hex;
      lctx.fillRect(px, y, 1, 1);
    },
    logicalW,
    logicalH,
  );
  lctx.globalAlpha = 1;

  const out = document.createElement('canvas');
  out.width = logicalW * scale;
  out.height = logicalH * scale;
  const octx = out.getContext('2d')!;
  octx.imageSmoothingEnabled = false;
  octx.drawImage(low, 0, 0, out.width, out.height);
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
    const densityAt = (px: number, py: number): number => {
      let maxD = -1;
      for (const pf of puffs) {
        const dx = px - pf.cx;
        const dy = py - pf.cy;
        const norm = Math.sqrt((dx * dx) / (pf.rx * pf.rx) + (dy * dy) / (pf.ry * pf.ry));
        const billow =
          Math.sin(px * 0.14 + py * 0.09) * 0.04 + Math.cos(px * 0.27 - py * 0.12) * 0.025;
        const d = 1 - norm + billow;
        if (d > maxD) maxD = d;
      }
      if (py > flatBaseY) {
        maxD -= (py - flatBaseY) * 0.18;
      }
      // Taper outer horizontal tips cleanly to zero
      const edgeDist = Math.min(px, w - 1 - px);
      if (edgeDist < 18) {
        maxD -= (18 - edgeDist) * 0.06;
      }
      return maxD;
    };

    const lightDx = moonFromRight ? 2 : -2;

    for (let y = 2; y < h - 2; y++) {
      for (let x = 2; x < w - 2; x++) {
        const d = densityAt(x, y);
        if (d <= 0) continue;

        const dAbove1 = densityAt(x, y - 1);
        const dAbove2 = densityAt(x, y - 2);
        const dMoonSide = densityAt(x + lightDx, y - 1);
        const dBelow = densityAt(x, y + 2);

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
      const density = (px: number, py: number): number => {
        let best = -1;
        for (const b of sp.blobs) {
          const d = 1 - Math.hypot(px - b.x, py - b.y) / b.r;
          if (d > best) best = d;
        }
        return best;
      };
      const baseAlpha = 0.88 - stageIdx * 0.13;
      for (let y = 1; y < h - 1; y++) {
        for (let x = 1; x < w - 1; x++) {
          const d = density(x, y);
          if (d <= 0) continue;
          const dTopRight = density(x + 1, y - 1);
          const dBotLeft = density(x - 1, y + 1);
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

/**
 * Translucent Underwater Pixel Caustic Web Tile (`192 x 128`):
 * Projects shimmering submerged light cells inside flooded compartments!
 */
function buildWaterCausticsTile(): HTMLCanvasElement {
  return createPixelArtCanvas(96, 64, 2, true, (setPx, w, h) => {
    for (let y = 0; y < h; y++) {
      const ay = (y / h) * Math.PI * 2;
      for (let x = 0; x < w; x++) {
        const ax = (x / w) * Math.PI * 2;
        const c1 = Math.sin(ax * 2 + Math.sin(ay * 2) * 0.85);
        const c2 = Math.cos(ay * 2 - Math.cos(ax * 3) * 0.75);
        const ridge = 1 - Math.abs(c1 + c2) * 0.85;
        if (ridge > 0.76) {
          setPx(x, y, '#e0f2fe', 0.34);
        } else if (ridge > 0.56) {
          setPx(x, y, '#7dd3fc', 0.2);
        }
      }
    }
  });
}

function buildFlotsamRubberDuck(): HTMLCanvasElement {
  const rows = [
    '......................',
    '........KKKK..........',
    '.......KYYYYK.........',
    '......KYYYYYYK........',
    '......KYYKWKYYKKK.....',
    '......KYYYYYYKOOOK....',
    '.......KYYYYYKOOOK....',
    '....KKKKYYYYYKKKK.....',
    '...KYYYYYYYYYYYYK.....',
    '..KYYYYGYYYYGYYYYK....',
    '..KYYYGGGYYGGGYYYK....',
    '..KYYYYGGGGGGYYYYK....',
    '...KYYYYYYYYYYYYK.....',
    '....KKKKKKKKKKKK......',
    '...CCCCCCCCCCCCCC.....',
    '......................',
  ];
  const pal: Record<string, string> = {
    K: '#070b16',
    Y: '#facc15',
    G: '#eab308',
    W: '#f8fafc',
    O: '#f97316',
    C: '#7dd3fc',
  };
  return createPixelArtCanvas(22, rows.length, 2, false, (setPx) => {
    for (let y = 0; y < rows.length; y++) {
      for (let x = 0; x < rows[y].length; x++) {
        const ch = rows[y][x];
        if (pal[ch]) setPx(x, y, pal[ch], ch === 'C' ? 0.75 : 1);
      }
    }
  });
}

function buildFlotsamLifeRing(): HTMLCanvasElement {
  const rows = [
    '..........................',
    '......KKKKKKKKKKKKKK......',
    '....KKWWWWOOOOOOWWWWKK....',
    '...KWWWWWOOOOOOOOOWWWWK...',
    '..KWWWKKKKKKKKKKKKKKWWWK..',
    '..KOOOK............KOOOK..',
    '..KOOOK............KOOOK..',
    '...KWWKKKKKKKKKKKKKKWWK...',
    '....KKWWWWOOOOOOWWWWKK....',
    '......KKKKKKKKKKKKKK......',
    '....CCCCCCCCCCCCCCCCCC....',
    '..........................',
  ];
  const pal: Record<string, string> = {
    K: '#070b16',
    W: '#f8fafc',
    O: '#f97316',
    C: '#bae6fd',
  };
  return createPixelArtCanvas(26, rows.length, 2, false, (setPx) => {
    for (let y = 0; y < rows.length; y++) {
      for (let x = 0; x < rows[y].length; x++) {
        const ch = rows[y][x];
        if (pal[ch]) setPx(x, y, pal[ch], ch === 'C' ? 0.78 : 1);
      }
    }
  });
}

function buildRoomWaterBodyTile(): HTMLCanvasElement {
  return createPixelArtCanvas(96, 64, 2, true, (setPx, w, h) => {
    for (let y = 0; y < h; y++) {
      const vFrac = y / Math.max(1, h - 1);
      for (let x = 0; x < w; x++) {
        const angX = (x / w) * Math.PI * 2;
        const angY = (y / h) * Math.PI * 2;
        const swellLight =
          Math.sin(angX + Math.sin(angY) * 0.75) * 0.52 +
          Math.cos(angY - angX * 2) * 0.34;

        const shade = 1 - vFrac * 0.74 + swellLight * 0.24;
        let col: string;
        if (shade > 0.88) col = '#38bdf8';
        else if (shade > 0.66) col = '#0284c7';
        else if (shade > 0.44) col = '#0369a1';
        else if (shade > 0.22) col = '#075985';
        else col = '#0c4a6e';

        setPx(x, y, col, 0.62);
      }
    }
  });
}

function buildWaterfallChuteTile(): HTMLCanvasElement {
  return createPixelArtCanvas(28, 64, 2, true, (setPx, w, h) => {
    for (let y = 0; y < h; y++) {
      const angY = (y / h) * Math.PI * 2;
      for (let x = 3; x < w - 3; x++) {
        const centerFactor = 1 - Math.abs(x - w * 0.5) / (w * 0.5 - 3);
        const ribbon = Math.sin((x - 3) * 0.65 + angY * 2) * 0.5 + centerFactor * 0.6;
        if (ribbon > 0.78) {
          setPx(x, y, '#f0fdfa', 0.9);
        } else if (ribbon > 0.46) {
          setPx(x, y, '#67e8f9', 0.82);
        } else if (ribbon > 0.16) {
          setPx(x, y, '#0284c7', 0.72);
        } else {
          setPx(x, y, '#075985', 0.48);
        }
      }
    }
  });
}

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
    funnelPuffs: buildFunnelSteamPuffs(),
    waterCaustics: buildWaterCausticsTile(),
    flotsamDuck: buildFlotsamRubberDuck(),
    flotsamRing: buildFlotsamLifeRing(),
    roomWaterBody: buildRoomWaterBodyTile(),
    waterfallChute: buildWaterfallChuteTile(),
  };
  return cachedAssets;
}

export function registerPixelWaterTextures(scene: Phaser.Scene): void {
  const assets = getSharedPixelWaterAssets();
  const entries: Array<[string, HTMLCanvasElement]> = [
    ['tex_cloud_bank_a', assets.cloudBankA],
    ['tex_cloud_bank_b', assets.cloudBankB],
    ['tex_cloud_bank_c', assets.cloudBankC],
    ['tex_hd_aurora_silk', assets.aurora],
    ['tex_hd_icebergs_far', assets.icebergsFar],
    ['tex_hd_icebergs_near', assets.icebergsNear],
    ['tex_water_caustics', assets.waterCaustics],
    ['tex_hd_room_water_body', assets.roomWaterBody],
    ['tex_hd_waterfall_chute', assets.waterfallChute],
    ...assets.funnelPuffs.map(
      (c, idx) => [`tex_funnel_puff_${idx}`, c] as [string, HTMLCanvasElement],
    ),
  ];

  for (const [key, srcCanvas] of entries) {
    if (scene.textures.exists(key)) continue;
    const tex = scene.textures.createCanvas(key, srcCanvas.width, srcCanvas.height);
    if (!tex) continue;
    const ctx = tex.getContext();
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, srcCanvas.width, srcCanvas.height);
    ctx.drawImage(srcCanvas, 0, 0);
    tex.setFilter(Phaser.Textures.FilterMode.NEAREST);
    tex.refresh();
  }
}
