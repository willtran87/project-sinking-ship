import Phaser from 'phaser';

export interface OceanStageRenderParams {
  timeSec: number;
  dt: number;
  globalFlood: number;
  shipTiltDeg: number;
  sprint: number;
  /** World Y of the bottom edge of the lowest deck (drives the waterline). Defaults to the 4-deck hull. */
  hullBottomY?: number;
}

/**
 * Studio-Grade Perspective Pixel-Art Sky & Atlantic Ocean Stage:
 * - Zero tiled repeating Hokusai wave curls!
 * - Smooth silk aurora ribbon, twinkling stars, crescent moon, and 3 standalone asymmetric cloud banks.
 * - Perspective-foreshortened, non-repeating multi-harmonic ocean swells from horizon to foreground.
 * - Crisp hull waterline wake + live shimmering crimson keel, golden porthole, and silver moonlight reflections.
 */
export class ParallaxOceanStage {
  private bgRoot: Phaser.GameObjects.Container;
  private fgRoot: Phaser.GameObjects.Container;

  private skyAndSeaBgGraphics: Phaser.GameObjects.Graphics;
  private auroraTile: Phaser.GameObjects.TileSprite;
  private cloudLeftImg: Phaser.GameObjects.Image;
  private cloudRightImg: Phaser.GameObjects.Image;
  private cloudWispImg: Phaser.GameObjects.Image;
  private farIcebergTile: Phaser.GameObjects.TileSprite;

  private fgOceanGraphics: Phaser.GameObjects.Graphics;

  private smoothPtrX = 0;
  private smoothPtrY = 0;

  constructor(private scene: Phaser.Scene) {
    this.bgRoot = scene.add.container(0, 0);
    this.skyAndSeaBgGraphics = scene.add.graphics();

    this.auroraTile = scene.add
      .tileSprite(555, 96, 1480, 220, 'tex_hd_aurora_silk')
      .setOrigin(0.5, 0.5)
      .setTileScale(0.58, 0.78)
      .setAlpha(0.95)
      .setBlendMode(Phaser.BlendModes.ADD);

    this.cloudLeftImg = scene.add
      .image(76, 168, 'tex_cloud_bank_a')
      .setOrigin(0.5, 0.5)
      .setScale(0.34)
      .setAlpha(0.84);
    this.cloudRightImg = scene.add
      .image(905, 118, 'tex_cloud_bank_b')
      .setOrigin(0.5, 0.5)
      .setScale(0.33)
      .setAlpha(0.86);
    this.cloudWispImg = scene.add
      .image(468, 88, 'tex_cloud_bank_c')
      .setOrigin(0.5, 0.5)
      .setScale(0.32)
      .setAlpha(0.66);

    this.farIcebergTile = scene.add
      .tileSprite(500, 398, 1440, 118, 'tex_hd_icebergs_far')
      .setOrigin(0.5, 1)
      .setAlpha(0.68);

    this.bgRoot.add([
      this.skyAndSeaBgGraphics,
      this.auroraTile,
      this.cloudWispImg,
      this.cloudLeftImg,
      this.cloudRightImg,
      this.farIcebergTile,
    ]);

    // Foreground waterline wake & shimmering perspective ocean reflections (in front of lower keel rim)
    this.fgRoot = scene.add.container(0, 0);
    this.fgOceanGraphics = scene.add.graphics();
    this.fgRoot.add([this.fgOceanGraphics]);
  }

  public bringForegroundToTop(): void {
    this.scene.children.bringToTop(this.fgRoot);
  }

  public render(params: OceanStageRenderParams): void {
    const { timeSec: t, dt, globalFlood, shipTiltDeg } = params;
    const cam = this.scene.cameras.main;

    const ptr = this.scene.input?.activePointer;
    const gw = Math.max(1, this.scene.scale.width);
    const gh = Math.max(1, this.scene.scale.height);
    const rawNx = ptr && (ptr.x !== 0 || ptr.y !== 0) ? (ptr.x / gw - 0.5) * 2 : 0;
    const rawNy = ptr && (ptr.x !== 0 || ptr.y !== 0) ? (ptr.y / gh - 0.5) * 2 : 0;
    const targetPx = rawNx + Math.sin(t * 0.32) * 0.14 + shipTiltDeg * 0.02;
    const targetPy = rawNy + Math.cos(t * 0.26) * 0.08;

    const ease = Math.min(1, dt * 5.0);
    this.smoothPtrX += (targetPx - this.smoothPtrX) * ease;
    this.smoothPtrY += (targetPy - this.smoothPtrY) * ease;

    const pxBase = -this.smoothPtrX * 16;
    const pyBase = -this.smoothPtrY * 7;

    const viewLeft = Math.floor(cam.worldView.x - 40);
    const viewRight = Math.ceil(cam.worldView.right + 40);
    const viewTop = Math.floor(cam.worldView.y - 32);
    const viewBottom = Math.ceil(cam.worldView.bottom + 36);
    const spanW = Math.max(1400, viewRight - viewLeft);

    const sinkOffset = Math.max(0, (globalFlood - 10) * 0.45);
    const shipBob = Math.sin(t * 1.4) * 1.6;
    // Hug the actual crimson keel rim (lowest deck bottom + keel plate) so the white boot-top & red anti-fouling hull stay proudly visible!
    const hullBottomY = params.hullBottomY ?? 570;
    const waterlineY = Math.round(hullBottomY + 17 + sinkOffset + shipBob * 0.45);
    const horizonY = Math.round(hullBottomY - 130 + pyBase * 0.25);

    const bg = this.skyAndSeaBgGraphics;
    bg.clear();

    // ==================== 1. DEEP ARCTIC NIGHT SKY & TWINKLING STARS ====================
    const skyBands = [
      { yFrac: 0.0, col: 0x040818 },
      { yFrac: 0.28, col: 0x061028 },
      { yFrac: 0.56, col: 0x09193a },
      { yFrac: 0.82, col: 0x0c224a },
    ];
    const skyH = Math.max(120, horizonY - viewTop);
    for (let b = 0; b < skyBands.length; b++) {
      const y0 = Math.round(viewTop + skyBands[b].yFrac * skyH);
      const y1 =
        b + 1 < skyBands.length ? Math.round(viewTop + skyBands[b + 1].yFrac * skyH) : horizonY;
      bg.fillStyle(skyBands[b].col, 1);
      bg.fillRect(viewLeft, y0, spanW, Math.max(2, y1 - y0));
    }

    // Twinkling pixel stars & 4-point glints
    const pStarX = pxBase * 0.08;
    const pStarY = pyBase * 0.08;
    for (let i = 0; i < 42; i++) {
      const sx = Math.round(viewLeft + ((i * 197 + 63) % Math.max(1100, spanW - 40)) + pStarX);
      const sy = Math.round(10 + ((i * 53 + 17) % Math.max(120, horizonY - 40)) + pStarY);
      const twinkle = 0.25 + 0.75 * Math.abs(Math.sin(t * (1.1 + (i % 5) * 0.38) + i * 2.1));
      bg.fillStyle(i % 4 === 0 ? 0xbae6fd : 0xfef9c3, twinkle * 0.86);
      bg.fillRect(sx, sy, 2, 2);
      if (i % 6 === 0 && twinkle > 0.8) {
        bg.fillStyle(0xffffff, (twinkle - 0.74) * 2.6);
        bg.fillRect(sx - 2, sy, 6, 2);
        bg.fillRect(sx, sy - 2, 2, 6);
      }
    }

    // Crisp Pixel Crescent Moon + Subtle Atmospheric Halo
    const moonX = Math.round(622 + pxBase * 0.06);
    const moonY = Math.round(74 + pyBase * 0.06);
    bg.fillStyle(0x38bdf8, 0.07);
    bg.fillCircle(moonX, moonY, 46);
    bg.fillStyle(0xbae6fd, 0.13);
    bg.fillCircle(moonX, moonY, 26);
    const moonR = 18;
    for (let dy = -moonR; dy <= moonR; dy += 2) {
      for (let dx = -moonR; dx <= moonR; dx += 2) {
        if (dx * dx + dy * dy > moonR * moonR) continue;
        const cdx = dx + 7;
        const cdy = dy + 2;
        if (cdx * cdx + cdy * cdy < 15.4 * 15.4) {
          bg.fillStyle(0x162c54, 0.32);
          bg.fillRect(moonX + dx, moonY + dy, 2, 2);
        } else {
          bg.fillStyle(dx * dx + dy * dy > 13 * 13 ? 0xf8fafc : 0xe0f2fe, 0.96);
          bg.fillRect(moonX + dx, moonY + dy, 2, 2);
        }
      }
    }

    // Silk Aurora Ribbon & Asymmetric Standalone Cloud Formations
    this.auroraTile
      .setPosition(555 + pxBase * 0.12, 98 + pyBase * 0.12)
      .setSize(Math.max(1480, spanW + 120), 220);
    this.auroraTile.tilePositionX = t * 5.2 - pxBase * 0.15;

    const driftA = ((t * 2.6) % 1400) * 0.08;
    this.cloudLeftImg.setPosition(
      Math.round(76 + Math.sin(t * 0.09) * 14 + pxBase * 0.2 - driftA * 0.2),
      Math.round(168 + pyBase * 0.16),
    );
    this.cloudRightImg.setPosition(
      Math.round(905 + Math.cos(t * 0.08) * 16 + pxBase * 0.22),
      Math.round(118 + pyBase * 0.18),
    );
    this.cloudWispImg.setPosition(
      Math.round(468 + Math.sin(t * 0.12) * 12 + pxBase * 0.15),
      Math.round(88 + pyBase * 0.14),
    );

    this.farIcebergTile
      .setPosition(500 + pxBase * 0.28, horizonY + 2)
      .setSize(spanW, 118);
    this.farIcebergTile.tilePositionX = 180 - pxBase * 0.35;

    // ==================== 2. PERSPECTIVE MID-SEA & MOONLIGHT PATH (BEHIND HULL) ====================
    const midSeaH = Math.max(40, waterlineY - horizonY + 12);
    const bgSeaBands = [
      { f0: 0.0, f1: 0.22, col: 0x06142e },
      { f0: 0.22, f1: 0.52, col: 0x081c3c },
      { f0: 0.52, f1: 0.82, col: 0x0a254d },
      { f0: 0.82, f1: 1.0, col: 0x0d2f5e },
    ];
    for (const sb of bgSeaBands) {
      const y0 = Math.round(horizonY + sb.f0 * midSeaH);
      const y1 = Math.round(horizonY + sb.f1 * midSeaH);
      bg.fillStyle(sb.col, 1);
      bg.fillRect(viewLeft, y0, spanW, Math.max(2, y1 - y0));
    }

    // Crisp horizon silver-blue rim
    bg.fillStyle(0x38bdf8, 0.28);
    bg.fillRect(viewLeft, horizonY, spanW, 2);

    // Perspective-foreshortened distant wavelets & shimmering Moonlight Path
    for (let r = 0; r < 14; r++) {
      const z = r / 13; // 0 = horizon, 1 = hull waterline
      const rowY = Math.round(horizonY + 3 + Math.pow(z, 1.65) * (midSeaH - 8));
      const rowThick = z > 0.65 ? 2 : 1;

      // Shimmering silver-blue Moonlight Path centered under moonX
      const moonSpread = 22 + z * 95;
      const glintShift = Math.sin(t * 2.1 + r * 1.7) * (8 + z * 16);
      const glintW = Math.round(16 + z * 42 + Math.cos(t * 2.7 + r * 2.3) * 8);
      bg.fillStyle(0xbae6fd, 0.16 + (1 - z) * 0.18);
      bg.fillRect(Math.round(moonX + glintShift - glintW * 0.5), rowY, glintW, rowThick);
      if (r % 2 === 0) {
        const sideShift = Math.cos(t * 1.8 - r * 1.3) * moonSpread * 0.65;
        bg.fillStyle(0x7dd3fc, 0.14);
        bg.fillRect(Math.round(moonX + sideShift - glintW * 0.3), rowY + 1, Math.round(glintW * 0.6), 1);
      }

      // Non-repeating open-sea wavelet highlights on flanking ocean
      for (let wIdx = 0; wIdx < 9; wIdx++) {
        const seedX =
          viewLeft +
          (((wIdx * 211 + r * 137 + Math.round(t * (6 + z * 14))) % spanW + spanW) % spanW);
        const wLen = Math.round(14 + z * 38 + ((wIdx * 17 + r * 7) % 18));
        bg.fillStyle(0x1e4b85, 0.48);
        bg.fillRect(seedX, rowY, wLen, rowThick + 1);
        if ((wIdx + r) % 3 === 0) {
          bg.fillStyle(0x38bdf8, 0.24);
          bg.fillRect(seedX + 3, rowY, Math.max(4, wLen - 8), 1);
        }
      }
    }

    // ==================== 3. FOREGROUND NON-REPEATING SWELLS, HULL WAKE & REFLECTIONS ====================
    const fg = this.fgOceanGraphics;
    fg.clear();

    const fgDepth = Math.max(60, viewBottom - waterlineY + 16);

    // Multi-harmonic non-repeating horizontal ocean waterline (irrational wave numbers prevent ANY visual repetition while the ship tilts naturally in the sea!)
    const sampleWaterlineY = (wx: number): number => {
      const hullProximity = wx > 40 && wx < 965 ? 0.48 : 0.92;
      const swell =
        (Math.sin(wx * 0.0113 - t * 1.85) * 2.8 +
          Math.sin(wx * 0.0271 + t * 2.35) * 1.6 +
          Math.cos(wx * 0.0493 - t * 3.1) * 0.9) *
        hullProximity;
      return Math.round(waterlineY + swell);
    };

    // Base foreground deep sapphire-atlantic body with organic stepped waterline
    const stepX = 4;
    for (let x = viewLeft; x < viewRight; x += stepX) {
      const wy = sampleWaterlineY(x);
      const colH = Math.max(8, viewBottom - wy);

      // Layered vertical depth gradient in crisp pixel bands
      fg.fillStyle(0x0c3564, 0.96);
      fg.fillRect(x, wy, stepX, 14);
      fg.fillStyle(0x09274c, 0.98);
      fg.fillRect(x, wy + 14, stepX, 26);
      fg.fillStyle(0x071c3a, 1);
      fg.fillRect(x, wy + 40, stepX, 34);
      if (colH > 74) {
        fg.fillStyle(0x051329, 1);
        fg.fillRect(x, wy + 74, stepX, colH - 74);
      }

      // Hull waterline contact foam lace (brightest along the crimson hull & bow/stern!)
      const alongHull = x >= 24 && x <= 988;
      const foamWave =
        Math.sin(x * 0.041 + t * 3.4) * 0.5 + Math.cos(x * 0.089 - t * 2.6) * 0.5;
      if (alongHull) {
        const bowBoost = x > 845 || x < 145 ? 2 : 0;
        const foamThick = (foamWave > 0.15 ? 3 : 2) + bowBoost;
        fg.fillStyle(0x38bdf8, 0.85);
        fg.fillRect(x, wy + 1, stepX, foamThick + 2);
        fg.fillStyle(foamWave > -0.1 ? 0xf0f9ff : 0xbae6fd, 0.94);
        fg.fillRect(x, wy - 1, stepX, foamThick);
      } else {
        fg.fillStyle(0x38bdf8, 0.62);
        fg.fillRect(x, wy, stepX, 2);
        if (foamWave > 0.32) {
          fg.fillStyle(0xe0f2fe, 0.8);
          fg.fillRect(x, wy - 1, stepX, 2);
        }
      }
    }

    // Live Shimmering Hull, Porthole & Moonlight Reflections on Foreground Swells!
    for (let band = 0; band < 16; band++) {
      const f = band / 15; // 0 = right below keel, 1 = bottom edge of screen
      const by = Math.round(waterlineY + 5 + Math.pow(f, 1.35) * (fgDepth - 12));
      if (by > viewBottom) break;
      const bandThick = f > 0.55 ? 3 : 2;
      const waveShift = Math.sin(t * 2.8 + band * 1.35) * (6 + f * 18);

      // A) Crimson Anti-Fouling Hull Reflection Ribbons (fades naturally over first 42% of foreground depth)
      if (f < 0.44) {
        const hullFade = (1 - f / 0.44) * 0.42;
        for (let seg = 0; seg < 11; seg++) {
          const rx = Math.round(88 + seg * 78 + Math.sin(t * 2.3 + seg * 1.9 + band) * 11);
          const rw = Math.round(44 - f * 22 + ((seg * 7 + band * 3) % 14));
          fg.fillStyle(band % 2 === 0 ? 0x9f1239 : 0xbe123c, hullFade);
          fg.fillRect(rx, by, rw, 2);
        }
      }

      // B) Warm Golden Hull Porthole & Bridge Console Reflections
      const goldSpots = [165, 295, 435, 565, 705, 845];
      if (f < 0.68) {
        const goldAlpha = (1 - f / 0.68) * 0.36;
        for (let gIdx = 0; gIdx < goldSpots.length; gIdx++) {
          if ((gIdx + band) % 2 !== 0) continue;
          const gx = Math.round(
            goldSpots[gIdx] + Math.sin(t * 3.1 + gIdx * 2.1 + band * 0.9) * (5 + f * 12),
          );
          const gwSeg = Math.round(14 + (1 - f) * 12);
          fg.fillStyle(band < 4 ? 0xfef08a : 0xf59e0b, goldAlpha);
          fg.fillRect(gx - (gwSeg >> 1), by, gwSeg, 2);
        }
      }

      // C) Non-Repeating Perspective Ocean Swell Ridges & Moonlit Cerulean Facets across full width
      const swellCount = 7;
      for (let s = 0; s < swellCount; s++) {
        // Irrational spacing + opposite phase drift so crests feel organic & never line up in columns
        const rawX =
          (s * 241 + band * 163 + waveShift + t * (12 + f * 16) * (band % 2 === 0 ? 1 : -0.65)) %
          spanW;
        const sx = Math.round(viewLeft + ((rawX + spanW) % spanW));
        const sw = Math.round(34 + f * 68 + ((s * 29 + band * 13) % 36));

        fg.fillStyle(0x13477a, 0.52);
        fg.fillRect(sx, by, sw, bandThick + 1);
        fg.fillStyle(0x0284c7, 0.34);
        fg.fillRect(sx + 4, by, Math.max(8, sw - 10), bandThick);

        // Delicate moonlit silver-cyan crest sparkle on select swells
        const nearMoonColumn = Math.abs(sx + sw * 0.5 - moonX) < 190;
        if (nearMoonColumn || (s + band) % 4 === 0) {
          fg.fillStyle(nearMoonColumn ? 0xbae6fd : 0x38bdf8, nearMoonColumn ? 0.38 : 0.24);
          fg.fillRect(sx + 8, by, Math.max(6, Math.round(sw * 0.42)), 1.5);
        }
      }
    }

    // Crisp Pixel-Art Parted Bow & Stern Wake Froth Ribbons (hugs hull entry & stern rudder cleanly!)
    for (const side of [-1, 1]) {
      const anchorX = side < 0 ? 74 : 928;
      for (let k = 0; k < 5; k++) {
        const spread = k * 14 * side + Math.sin(t * 2.8 + k * 1.4) * 4;
        const wx = Math.round(anchorX - spread);
        const wy = sampleWaterlineY(wx) + k * 2;
        const segW = Math.round(22 - k * 3);
        fg.fillStyle(0x7dd3fc, 0.55 - k * 0.08);
        fg.fillRect(wx - (segW >> 1), wy + 1, segW + 4, 2);
        fg.fillStyle(0xf0f9ff, 0.85 - k * 0.14);
        fg.fillRect(wx - (segW >> 1), wy - 1, segW, 2);
      }
    }
  }
}
