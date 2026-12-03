import { getSharedPixelWaterAssets } from './PixelWaterTextures';

export interface TitleParallaxTransform {
  shipOffsetX: number;
  shipOffsetY: number;
  shipRollRad: number;
  pxBase: number;
  pyBase: number;
}

/**
 * Multi-Plane Painterly High-Resolution Pixel-Art Parallax Stage for TitleScreen:
 * - Sculpted Arctic night sky, crescent moon, silk aurora ribbons, silver-lined storm clouds & glaciers
 * - Broken silver-cyan moonlight reflection path ("Moon-Path") across horizon & mid swells
 * - Intact, tear-free elliptical ocean-orbital wave motion (`ocean_layer_horizon`, `ocean_layer_mid`, `ocean_layer_fore`)
 * - Warm multi-ribbon porthole reflections, hull surge cushions, crest glints, and bobbing tech-satire flotsam!
 */
export class TitleParallaxBackdrop {
  private smoothPtrX = 0;
  private smoothPtrY = 0;
  private targetPtrX = 0;
  private targetPtrY = 0;

  private horizonWaveImg: HTMLImageElement;
  private midWaveImg: HTMLImageElement;
  private foreWaveImg: HTMLImageElement;
  private sternSurfImg: HTMLImageElement;
  private bowSurfImg: HTMLImageElement;

  private horizonLoaded = false;
  private midLoaded = false;
  private foreLoaded = false;
  private sternSurfLoaded = false;
  private bowSurfLoaded = false;

  constructor() {
    this.horizonWaveImg = new Image();
    this.horizonWaveImg.src = 'assets/world/ocean_layer_horizon.png';
    this.horizonWaveImg.onload = () => {
      this.horizonLoaded = true;
    };

    this.midWaveImg = new Image();
    this.midWaveImg.src = 'assets/world/ocean_layer_mid.png';
    this.midWaveImg.onload = () => {
      this.midLoaded = true;
    };

    this.foreWaveImg = new Image();
    this.foreWaveImg.src = 'assets/world/ocean_layer_fore.png';
    this.foreWaveImg.onload = () => {
      this.foreLoaded = true;
    };

    this.sternSurfImg = new Image();
    this.sternSurfImg.src = 'assets/sprites/fx_surf_stern.png';
    this.sternSurfImg.onload = () => {
      this.sternSurfLoaded = true;
    };

    this.bowSurfImg = new Image();
    this.bowSurfImg.src = 'assets/sprites/fx_surf_bow.png';
    this.bowSurfImg.onload = () => {
      this.bowSurfLoaded = true;
    };
  }

  public setNormalizedPointer(nx: number, ny: number): void {
    this.targetPtrX = Math.max(-1, Math.min(1, nx));
    this.targetPtrY = Math.max(-1, Math.min(1, ny));
  }

  public stepAndComputeTransform(t: number, dt: number): TitleParallaxTransform {
    const ambientX = Math.sin(t * 0.36) * 0.2;
    const ambientY = Math.cos(t * 0.29) * 0.14;
    const ease = Math.min(1, dt * 5.0);

    this.smoothPtrX += (this.targetPtrX + ambientX - this.smoothPtrX) * ease;
    this.smoothPtrY += (this.targetPtrY + ambientY - this.smoothPtrY) * ease;

    const pxBase = -this.smoothPtrX * 26;
    const pyBase = -this.smoothPtrY * 13;

    const shipSwellX = Math.sin(t * 1.05) * 3.5;
    const shipSwellY = Math.sin(t * 1.65) * 4.5 + Math.cos(t * 0.85) * 2.0;

    const shipOffsetX = Math.round(pxBase * 0.74 + shipSwellX);
    const shipOffsetY = Math.round(pyBase * 0.66 + shipSwellY);
    const shipRollRad = Math.sin(t * 1.25) * 0.0065;

    return {
      shipOffsetX,
      shipOffsetY,
      shipRollRad,
      pxBase,
      pyBase,
    };
  }

  public drawBackgroundAndBehindShipOcean(
    ctx: CanvasRenderingContext2D,
    t: number,
    tr: TitleParallaxTransform,
  ): void {
    const assets = getSharedPixelWaterAssets();
    const { pxBase, pyBase } = tr;

    // 1. Deep Arctic Night Sky Gradient + Occasional Distant Sheet-Lightning Rim Glow
    const skyGrad = ctx.createLinearGradient(0, -40, 0, 460);
    skyGrad.addColorStop(0, '#04081c');
    skyGrad.addColorStop(0.52, '#071130');
    skyGrad.addColorStop(1, '#0a1c44');
    ctx.fillStyle = skyGrad;
    ctx.fillRect(-100, -70, 1576, 540);

    // Subtle distant storm sheet-lightning pulse behind horizon clouds every ~16s
    const stormCycle = (t * 0.062) % 1;
    if (stormCycle > 0.93) {
      const flashU = (stormCycle - 0.93) / 0.07;
      const flicker = Math.sin(flashU * Math.PI * 3) > 0 ? Math.sin(flashU * Math.PI) * 0.16 : 0;
      if (flicker > 0.01) {
        const lGrad = ctx.createRadialGradient(280 + pxBase * 0.2, 230, 10, 280 + pxBase * 0.2, 230, 340);
        lGrad.addColorStop(0, `rgba(186, 230, 253, ${flicker})`);
        lGrad.addColorStop(0.5, `rgba(56, 189, 248, ${flicker * 0.45})`);
        lGrad.addColorStop(1, 'rgba(56, 189, 248, 0)');
        ctx.fillStyle = lGrad;
        ctx.fillRect(-80, 20, 760, 420);
      }
    }

    // 2. PLANE 0 (0.08x): Crisp Pixel Crescent Moon, Starfield & Periodic Shooting Stars
    const p0x = Math.round(pxBase * 0.08);
    const p0y = Math.round(pyBase * 0.08);
    const moonX = 686 + p0x;
    const moonY = 86 + p0y;

    for (let i = 0; i < 48; i++) {
      const sx = ((i * 197 + 44) % 1480) - 50 + p0x;
      const sy = ((i * 59 + 18) % 355) + p0y;
      // Keep stars clear of the moon's dark inner shadow disc!
      if (Math.hypot(sx - moonX, sy - moonY) < 42) continue;
      const tw = 0.25 + 0.75 * Math.abs(Math.sin(t * (1.35 + (i % 5) * 0.38) + i * 1.7));
      ctx.fillStyle =
        i % 4 === 0
          ? `rgba(186, 230, 253, ${tw})`
          : i % 7 === 0
            ? `rgba(196, 181, 253, ${tw * 0.9})`
            : `rgba(254, 249, 195, ${tw})`;
      ctx.fillRect(sx, sy, 2, 2);
      if (i % 5 === 0 && tw > 0.8) {
        ctx.fillStyle = `rgba(255, 255, 255, ${(tw - 0.72) * 2.5})`;
        ctx.fillRect(sx - 4, sy, 10, 2);
        ctx.fillRect(sx, sy - 4, 2, 10);
      }
    }

    this.drawPixelCrescentMoon(ctx, moonX, moonY);

    const meteorCyc = (t * 0.08) % 1;
    if (meteorCyc < 0.06) {
      const mp = meteorCyc / 0.06;
      const mx = 540 - mp * 220 + p0x;
      const my = 36 + mp * 72 + p0y;
      ctx.save();
      const mGrad = ctx.createLinearGradient(mx, my, mx + 48, my - 16);
      mGrad.addColorStop(0, `rgba(240, 249, 255, ${(1 - mp) * 0.85})`);
      mGrad.addColorStop(1, 'rgba(186, 230, 253, 0)');
      ctx.strokeStyle = mGrad;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(mx, my);
      ctx.lineTo(mx + 48, my - 16);
      ctx.stroke();
      ctx.restore();
    }

    // 3. PLANE 1 (0.15x): Seamless Painterly Silk Aurora Borealis Ribbons (Zero 12px Bar Gaps!)
    const p1x = pxBase * 0.15;
    const p1y = Math.round(pyBase * 0.15);
    ctx.save();
    ctx.globalAlpha = 0.85 + 0.12 * Math.sin(t * 0.7);
    this.drawFlatTiledStrip(
      ctx,
      assets.aurora,
      Math.round(14 + p1y + Math.sin(t * 0.45) * 4),
      160,
      t * 7.5 + p1x,
    );
    ctx.globalAlpha = 0.52 + 0.1 * Math.cos(t * 0.55);
    this.drawFlatTiledStrip(
      ctx,
      assets.aurora,
      Math.round(38 + p1y + Math.cos(t * 0.38) * 5),
      148,
      320 - t * 5.2 + p1x * 1.15,
    );
    ctx.restore();

    // 4. PLANE 2 (0.22x & 0.28x): Standalone Sculpted Silver-Lined Storm Cloud Banks
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    const cloudWrap = 1860;
    const farClouds = [
      { img: assets.cloudBankB, baseX: 160, y: 112, speed: 6.2, alpha: 0.52 },
      { img: assets.cloudBankC, baseX: 980, y: 126, speed: 5.4, alpha: 0.46 },
    ];
    for (const c of farClouds) {
      const cx =
        ((((c.baseX - t * c.speed + pxBase * 0.2) % cloudWrap) + cloudWrap) % cloudWrap) - 260;
      ctx.globalAlpha = c.alpha;
      ctx.drawImage(c.img, Math.round(cx), Math.round(c.y + pyBase * 0.2));
    }
    const nearClouds = [
      { img: assets.cloudBankA, baseX: 80, y: 138, speed: 10.8, alpha: 0.86 },
      { img: assets.cloudBankB, baseX: 760, y: 152, speed: 9.4, alpha: 0.82 },
      { img: assets.cloudBankC, baseX: 1340, y: 144, speed: 11.6, alpha: 0.78 },
    ];
    for (const c of nearClouds) {
      const cx =
        ((((c.baseX - t * c.speed + pxBase * 0.26) % cloudWrap) + cloudWrap) % cloudWrap) - 260;
      ctx.globalAlpha = c.alpha;
      ctx.drawImage(c.img, Math.round(cx), Math.round(c.y + pyBase * 0.26));
    }
    ctx.restore();

    // 5. Deep Midnight Sea Base + Far/Near Sculpted Glaciers + Horizon Ocean Plane
    const horizonY = Math.round(426 + pyBase * 0.34);
    ctx.fillStyle = '#050e24';
    ctx.fillRect(-100, horizonY + 8, 1576, 420);

    this.drawFlatTiledStrip(
      ctx,
      assets.icebergsFar,
      horizonY - 122,
      136,
      80 - t * 1.4 + pxBase * 0.32,
    );

    if (this.horizonLoaded) {
      this.drawOrbitalWavePlane(ctx, this.horizonWaveImg, {
        baseY: horizonY - 4,
        drawH: 192,
        scrollX: -t * 6.5 + pxBase * 0.38,
        orbitRx: 2.5,
        orbitRy: 1.5,
        swellFreq: 1.2,
        phase: 0.2,
        t,
      });
    }

    // Broken Silver-Cyan Moonlight Reflection Pillar ("Moon-Path") Across the Horizon Sea!
    this.drawMoonlightOceanPath(ctx, moonX, horizonY, t, pxBase);

    this.drawFlatTiledStrip(
      ctx,
      assets.icebergsNear,
      horizonY - 110,
      168,
      -48 - t * 2.5 + pxBase * 0.45,
    );

    // 6. Painterly Atlantic Mid-Ocean Swells Behind the Sinking Ship (0.56x & 0.72x Parallax)
    if (this.midLoaded) {
      this.drawOrbitalWavePlane(ctx, this.midWaveImg, {
        baseY: horizonY + 50,
        drawH: 256,
        scrollX: -t * 13.5 + pxBase * 0.56,
        orbitRx: 4.5,
        orbitRy: 2.8,
        swellFreq: 1.65,
        phase: 0.9,
        t,
      });

      // Lower Moon-Path Shimmer Ribbons Across the Mid-Ocean Swell Crests
      this.drawMidSwellMoonGlints(ctx, moonX, horizonY + 58, t, pxBase);

      this.drawOrbitalWavePlane(ctx, this.midWaveImg, {
        baseY: horizonY + 124,
        drawH: 262,
        scrollX: 688 + t * 18.5 + pxBase * 0.72,
        orbitRx: 5.5,
        orbitRy: 3.5,
        swellFreq: -1.95,
        phase: 2.4,
        t,
      });
    }
  }

  public drawSinkingShipLayer(
    ctx: CanvasRenderingContext2D,
    shipImg: HTMLImageElement,
    tr: TitleParallaxTransform,
  ): void {
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.translate(tr.shipOffsetX, tr.shipOffsetY);
    ctx.translate(720, 620);
    ctx.rotate(tr.shipRollRad);
    ctx.translate(-720, -620);
    ctx.drawImage(shipImg, 0, 0, 1376, 768);
    ctx.restore();
  }

  public drawHullContactAndForegroundWaves(
    ctx: CanvasRenderingContext2D,
    t: number,
    tr: TitleParallaxTransform,
  ): void {
    const { pxBase, pyBase, shipOffsetX, shipOffsetY } = tr;

    // 1. Subtle Warm Golden Porthole Shimmer on the Dark Waterline Below the Hull
    const portholeXs = [566, 612, 670, 735, 805, 880, 1078];
    ctx.save();
    for (let i = 0; i < portholeXs.length; i++) {
      const basePx = portholeXs[i] + shipOffsetX;
      const basePy = 652 + shipOffsetY * 0.65 + (i === 6 ? -10 : 0);
      const reflGrad = ctx.createRadialGradient(basePx, basePy + 3, 1, basePx, basePy + 4, 16);
      const alpha = 0.18 + 0.06 * Math.sin(t * 2.8 + i * 1.3);
      reflGrad.addColorStop(0, `rgba(254, 240, 138, ${alpha})`);
      reflGrad.addColorStop(0.6, `rgba(250, 204, 21, ${alpha * 0.4})`);
      reflGrad.addColorStop(1, 'rgba(250, 204, 21, 0)');
      ctx.fillStyle = reflGrad;
      ctx.fillRect(basePx - 16, basePy - 6, 32, 20);
    }
    ctx.restore();

    // 2. Painterly Stern & Bow Seafoam Surge Cushions Hugging the Hull Waterline
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    if (this.sternSurfLoaded) {
      const sw = 236;
      const sh = 96;
      const sx = Math.round(256 + shipOffsetX * 0.92 + Math.cos(t * 2.1) * 5);
      const sy = Math.round(608 + shipOffsetY * 0.85 + Math.sin(t * 2.1) * 3);
      ctx.globalAlpha = 0.9;
      ctx.drawImage(this.sternSurfImg, sx, sy, sw, sh);
    }
    if (this.bowSurfLoaded) {
      const bw = 278;
      const bh = 108;
      const bx = Math.round(1078 + shipOffsetX * 0.95 + Math.cos(t * 2.35 + 1.2) * 6);
      const by = Math.round(628 + shipOffsetY * 0.88 + Math.sin(t * 2.35 + 1.2) * 3.5);
      ctx.globalAlpha = 0.94;
      ctx.drawImage(this.bowSurfImg, bx, by, bw, bh);
    }
    ctx.restore();

    // 3. Secondary Foreground Atlantic Swell Plane (`ocean_layer_mid.png` at 0.96x Parallax)
    const midFgBaseY = Math.round(644 + pyBase * 0.86);
    if (this.midLoaded) {
      ctx.save();
      ctx.globalAlpha = 0.92;
      this.drawOrbitalWavePlane(ctx, this.midWaveImg, {
        baseY: midFgBaseY,
        drawH: 196,
        scrollX: 320 + t * 23 + pxBase * 0.96,
        orbitRx: 6.5,
        orbitRy: 3.5,
        swellFreq: 2.05,
        phase: 0.6,
        t,
      });
      ctx.restore();
    }

    // 4. Primary Foreground Curling Sapphire & Creamy-Whitecap Ocean Rollers (`ocean_layer_fore.png` at 1.24x Parallax)
    const foreBaseY = Math.round(648 + pyBase * 1.04);
    if (this.foreLoaded) {
      this.drawOrbitalWavePlane(ctx, this.foreWaveImg, {
        baseY: foreBaseY,
        drawH: 186,
        scrollX: -t * 31 + pxBase * 1.24,
        orbitRx: 8.5,
        orbitRy: 4.5,
        swellFreq: 2.35,
        phase: 1.9,
        t,
      });
    }
  }

  private drawMoonlightOceanPath(
    ctx: CanvasRenderingContext2D,
    moonX: number,
    horizonY: number,
    t: number,
    pxBase: number,
  ): void {
    // Soft atmospheric silver-cyan horizon glow right below the crescent moon
    const pathX = Math.round(moonX + pxBase * 0.22);
    const glow = ctx.createRadialGradient(pathX, horizonY + 18, 6, pathX, horizonY + 24, 150);
    glow.addColorStop(0, 'rgba(186, 230, 253, 0.22)');
    glow.addColorStop(0.55, 'rgba(56, 189, 248, 0.08)');
    glow.addColorStop(1, 'rgba(56, 189, 248, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(pathX - 155, horizonY - 10, 310, 95);

    // Perspective-widening broken 2px pixel-art silver shimmer bars on the water!
    for (let row = 0; row < 14; row++) {
      const u = row / 13;
      const ry = Math.round(horizonY + 2 + u * u * 64);
      const spread = 16 + u * 78;
      const sway = Math.sin(t * 2.1 + row * 0.85) * (3 + u * 8);
      const mainW = Math.round((10 + u * 26) / 2) * 2;
      const alpha = (0.68 - u * 0.34) * (0.78 + 0.22 * Math.sin(t * 3.4 + row * 1.3));

      ctx.fillStyle = row < 5 ? `rgba(240, 249, 255, ${alpha})` : `rgba(186, 230, 253, ${alpha})`;
      ctx.fillRect(Math.round(pathX + sway - mainW * 0.5), ry, mainW, 2);

      // Flanking broken sparkle dashes along the wider foreground rows
      if (row % 2 === 1) {
        const sideW = Math.max(4, Math.round((6 + u * 12) / 2) * 2);
        const sideOff = Math.round(spread * (0.55 + 0.25 * Math.cos(t * 1.7 + row)));
        ctx.fillStyle = `rgba(125, 211, 252, ${alpha * 0.72})`;
        ctx.fillRect(Math.round(pathX - sideOff), ry, sideW, 2);
        ctx.fillRect(Math.round(pathX + sideOff - sideW), ry + 2, sideW, 2);
      }
    }
  }

  private drawMidSwellMoonGlints(
    ctx: CanvasRenderingContext2D,
    moonX: number,
    baseY: number,
    t: number,
    pxBase: number,
  ): void {
    const center = moonX + pxBase * 0.38;
    for (let i = 0; i < 7; i++) {
      const sway = Math.sin(t * 1.9 + i * 1.4) * 46;
      const gx = Math.round(center + (i - 3) * 28 + sway);
      const gy = Math.round(baseY + i * 7 + Math.cos(t * 2.3 + i) * 3);
      const a = 0.24 + 0.16 * Math.sin(t * 3.1 + i * 1.9);
      ctx.fillStyle = `rgba(186, 230, 253, ${a})`;
      ctx.fillRect(gx - 6, gy, 12, 2);
    }
  }

  private drawOrbitalWavePlane(
    ctx: CanvasRenderingContext2D,
    img: HTMLImageElement,
    opts: {
      baseY: number;
      drawH: number;
      scrollX: number;
      orbitRx: number;
      orbitRy: number;
      swellFreq: number;
      phase: number;
      t: number;
    },
  ): void {
    const iw = img.naturalWidth || img.width;
    const ih = img.naturalHeight || img.height;
    if (iw <= 0 || ih <= 0) return;

    const orbX = Math.cos(opts.t * opts.swellFreq + opts.phase) * opts.orbitRx;
    const orbY = Math.sin(opts.t * opts.swellFreq + opts.phase) * opts.orbitRy;

    const wrappedX = ((Math.round(opts.scrollX + orbX) % iw) + iw) % iw;
    const destY = Math.round(opts.baseY + orbY);

    ctx.imageSmoothingEnabled = false;
    for (let x = wrappedX - iw - iw; x < 1496; x += iw) {
      if (x + iw < -120) continue;
      ctx.drawImage(img, 0, 0, iw, ih, x, destY, iw, opts.drawH);
    }
  }

  private drawFlatTiledStrip(
    ctx: CanvasRenderingContext2D,
    tile: HTMLCanvasElement,
    y: number,
    drawH: number,
    scrollX: number,
  ): void {
    const tw = tile.width;
    if (tw <= 0) return;
    const wrapped = ((Math.round(scrollX) % tw) + tw) % tw;
    ctx.imageSmoothingEnabled = false;
    for (let x = wrapped - tw - 128; x < 1490; x += tw) {
      ctx.drawImage(tile, x, y, tw, drawH);
    }
  }

  private drawPixelCrescentMoon(ctx: CanvasRenderingContext2D, cx: number, cy: number): void {
    const halo = ctx.createRadialGradient(cx, cy, 12, cx, cy, 98);
    halo.addColorStop(0, 'rgba(224, 242, 254, 0.32)');
    halo.addColorStop(0.45, 'rgba(56, 189, 248, 0.11)');
    halo.addColorStop(1, 'rgba(56, 189, 248, 0)');
    ctx.fillStyle = halo;
    ctx.fillRect(cx - 100, cy - 100, 200, 200);

    const R = 36;
    for (let dy = -R; dy <= R; dy += 2) {
      for (let dx = -R; dx <= R; dx += 2) {
        const distSq = dx * dx + dy * dy;
        if (distSq > R * R) continue;
        const cutDx = dx - 14;
        const cutDy = dy + 4;
        const inShadow = cutDx * cutDx + cutDy * cutDy < 31 * 31;
        if (inShadow) {
          ctx.fillStyle = 'rgba(15, 32, 68, 0.52)';
          ctx.fillRect(cx + dx, cy + dy, 2, 2);
        } else {
          const edge = distSq > (R - 5) * (R - 5);
          const innerRim = cutDx * cutDx + cutDy * cutDy < 34 * 34;
          ctx.fillStyle = edge || innerRim ? '#f8fafc' : '#bae6fd';
          ctx.fillRect(cx + dx, cy + dy, 2, 2);
        }
      }
    }
  }
}
