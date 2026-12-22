import { getSharedPixelWaterAssets } from './PixelWaterTextures';

/**
 * The title ship's heave on the swell, in scene pixels (down is positive), without the pointer's
 * parallax. Shared so whatever reacts to it (the splashes as she bottoms out) stays in step.
 */
export function shipHeave(t: number): number {
  return Math.sin(t * 1.65) * 7 + Math.cos(t * 0.85) * 3.2;
}

export interface TitleParallaxTransform {
  shipOffsetX: number;
  shipOffsetY: number;
  shipRollRad: number;
  pxBase: number;
  pyBase: number;
}

/**
 * Process-wide cache for the ocean wave sheets, crest lookup table, and static pre-rendered
 * sky/glow sprites. Previously each `TitleParallaxBackdrop` instance (Gate, Title, Voyage, End)
 * loaded its own 5 images and ran its own 1376x260 `getImageData` crest scan.
 */
interface SharedBackdropArt {
  horizonWaveImg: HTMLImageElement;
  midWaveImg: HTMLImageElement;
  foreWaveImg: HTMLImageElement;
  sternSurfImg: HTMLImageElement;
  bowSurfImg: HTMLImageElement;
  horizonLoaded: boolean;
  midLoaded: boolean;
  foreLoaded: boolean;
  sternSurfLoaded: boolean;
  bowSurfLoaded: boolean;
  midCrestY: Uint16Array | null;
  sternRoller: HTMLCanvasElement | null;
  moonSprite: HTMLCanvasElement | null;
  moonPathGlow: HTMLCanvasElement | null;
  portholeGlow: HTMLCanvasElement | null;
}

let sharedArt: SharedBackdropArt | null = null;
let sharedInitCount = 0;
const skyGradCache = new WeakMap<CanvasRenderingContext2D, CanvasGradient>();

function buildMidCrestProfile(midWaveImg: HTMLImageElement): Uint16Array | null {
  const iw = midWaveImg.naturalWidth || 1376;
  const ih = midWaveImg.naturalHeight || 260;
  const c = document.createElement('canvas');
  c.width = iw;
  c.height = ih;
  const g = c.getContext('2d', { willReadFrequently: true });
  if (!g) return null;
  g.drawImage(midWaveImg, 0, 0);
  const d = g.getImageData(0, 0, iw, ih).data;
  const prof = new Uint16Array(iw);
  for (let x = 0; x < iw; x++) {
    let top = ih;
    for (let y = 0; y < ih; y++) {
      if (d[(y * iw + x) * 4 + 3] > 128) {
        top = y;
        break;
      }
    }
    prof[x] = top;
  }
  // Immediately release temporary backing store.
  c.width = 0;
  c.height = 0;
  return prof;
}

function buildMoonSprite(): HTMLCanvasElement {
  const size = 200;
  const cx = 100;
  const cy = 100;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;

  const halo = ctx.createRadialGradient(cx, cy, 12, cx, cy, 98);
  halo.addColorStop(0, 'rgba(224, 242, 254, 0.32)');
  halo.addColorStop(0.45, 'rgba(56, 189, 248, 0.11)');
  halo.addColorStop(1, 'rgba(56, 189, 248, 0)');
  ctx.fillStyle = halo;
  ctx.fillRect(0, 0, size, size);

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
  return c;
}

function buildMoonPathGlow(): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = 310;
  c.height = 95;
  const ctx = c.getContext('2d')!;
  const glow = ctx.createRadialGradient(155, 28, 6, 155, 34, 150);
  glow.addColorStop(0, 'rgba(186, 230, 253, 0.22)');
  glow.addColorStop(0.55, 'rgba(56, 189, 248, 0.08)');
  glow.addColorStop(1, 'rgba(56, 189, 248, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, 310, 95);
  return c;
}

function buildPortholeGlow(): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = 32;
  c.height = 20;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createRadialGradient(16, 9, 1, 16, 10, 16);
  grad.addColorStop(0, 'rgba(254, 240, 138, 1)');
  grad.addColorStop(0.6, 'rgba(250, 204, 21, 0.4)');
  grad.addColorStop(1, 'rgba(250, 204, 21, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 32, 20);
  return c;
}

function getSharedBackdropArt(): SharedBackdropArt {
  if (sharedArt) return sharedArt;
  sharedInitCount++;

  const horizonWaveImg = new Image();
  const midWaveImg = new Image();
  const foreWaveImg = new Image();
  const sternSurfImg = new Image();
  const bowSurfImg = new Image();

  const art: SharedBackdropArt = {
    horizonWaveImg,
    midWaveImg,
    foreWaveImg,
    sternSurfImg,
    bowSurfImg,
    horizonLoaded: false,
    midLoaded: false,
    foreLoaded: false,
    sternSurfLoaded: false,
    bowSurfLoaded: false,
    midCrestY: null,
    sternRoller: null,
    moonSprite: null,
    moonPathGlow: null,
    portholeGlow: null,
  };

  horizonWaveImg.onload = () => {
    art.horizonLoaded = true;
  };
  horizonWaveImg.src = 'assets/world/ocean_layer_horizon.png';

  midWaveImg.onload = () => {
    art.midLoaded = true;
    art.midCrestY = buildMidCrestProfile(midWaveImg);
  };
  midWaveImg.src = 'assets/world/ocean_layer_mid.png';

  foreWaveImg.onload = () => {
    art.foreLoaded = true;
  };
  foreWaveImg.src = 'assets/world/ocean_layer_fore.png';

  sternSurfImg.onload = () => {
    art.sternSurfLoaded = true;
  };
  sternSurfImg.src = 'assets/sprites/fx_surf_stern.webp';

  bowSurfImg.onload = () => {
    art.bowSurfLoaded = true;
  };
  bowSurfImg.src = 'assets/sprites/fx_surf_bow.webp';

  sharedArt = art;
  return art;
}

/** Diagnostic counter for tests verifying shared ocean asset deduplication. */
export function getSharedBackdropInitCount(): number {
  return sharedInitCount;
}

/** Dispose cached offscreen sprites and reset shared backdrop state. */
export function disposeSharedBackdropAssets(): void {
  if (!sharedArt) return;
  for (const c of [sharedArt.sternRoller, sharedArt.moonSprite, sharedArt.moonPathGlow, sharedArt.portholeGlow]) {
    if (c) {
      c.width = 0;
      c.height = 0;
    }
  }
  sharedArt = null;
}

function getSkyGradient(ctx: CanvasRenderingContext2D): CanvasGradient {
  let g = skyGradCache.get(ctx);
  if (!g) {
    g = ctx.createLinearGradient(0, -40, 0, 460);
    g.addColorStop(0, '#04081c');
    g.addColorStop(0.52, '#071130');
    g.addColorStop(1, '#0a1c44');
    skyGradCache.set(ctx, g);
  }
  return g;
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
  private art: SharedBackdropArt;

  constructor() {
    this.art = getSharedBackdropArt();
  }

  /** The distress flare. On for the title; the voyage and end screens turn it off. */
  public showFlare = true;

  /** How far the backdrop must paint, in scene pixels (the painted scene is 1376 x 768). */
  private minX = -100;
  private maxX = 1476;
  private skyTop = -70;

  /**
   * Where the painted 1376 x 768 scene sits in a window of this size, at an even scale, with the sea
   * along the bottom edge. It is always fitted to the window's height: a narrower window crops the
   * scene's sides, and a wider one shows the sea and sky running on past them (see setExtents), so a
   * very wide window never blows the scene up and cuts off its sky.
   */
  public static frame(cssW: number, cssH: number): { scale: number; offX: number; offY: number } {
    const scale = cssH / 768;
    return { scale, offX: (cssW - 1376 * scale) / 2, offY: cssH - 768 * scale };
  }

  /** Called when the view shows more than the painted scene, so sky and sea reach the screen edges. */
  public setExtents(minX: number, skyTop: number, maxX: number): void {
    this.minX = Math.min(-100, Math.floor(minX));
    this.maxX = Math.max(1476, Math.ceil(maxX));
    this.skyTop = Math.min(-70, Math.floor(skyTop));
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

    const shipSwellX = Math.sin(t * 1.05) * 5.5;
    const shipSwellY = shipHeave(t);

    const shipOffsetX = Math.round(pxBase * 0.74 + shipSwellX);
    const shipOffsetY = Math.round(pyBase * 0.66 + shipSwellY);
    const shipRollRad = Math.sin(t * 1.25) * 0.011;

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
    includeMidSwells = true,
  ): void {
    const assets = getSharedPixelWaterAssets();
    const art = this.art;
    const { pxBase, pyBase } = tr;

    // 1. Deep Arctic Night Sky Gradient (cached per canvas context) + Occasional Sheet-Lightning Rim Glow
    ctx.fillStyle = getSkyGradient(ctx);
    ctx.fillRect(this.minX, this.skyTop, this.maxX - this.minX, 470 - this.skyTop);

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

    // The sky can extend left and up past the painted scene (see setExtents), so stars fill that too.
    const starSpanX = this.maxX - 46 - this.minX;
    const starSpanY = 355 - this.skyTop;
    const starCount = Math.min(150, Math.round((starSpanX * starSpanY) / 11000));
    for (let i = 0; i < starCount; i++) {
      const sx = ((i * 197 + 44) % starSpanX) + this.minX + p0x;
      const sy = ((i * 59 + 18) % starSpanY) + this.skyTop + p0y;
      // Keep stars clear of the moon's dark inner shadow disc!
      const dxm = sx - moonX;
      const dym = sy - moonY;
      if (dxm * dxm + dym * dym < 42 * 42) continue;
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
    const cloudLead = -100 - this.minX;
    const cloudWrap = 1860 + cloudLead + (this.maxX - 1476);
    const farClouds = [
      { img: assets.cloudBankB, baseX: 160, y: 112, speed: 6.2, alpha: 0.52 },
      { img: assets.cloudBankC, baseX: 980, y: 126, speed: 5.4, alpha: 0.46 },
    ];
    for (const c of farClouds) {
      const cx =
        ((((c.baseX - t * c.speed + pxBase * 0.2) % cloudWrap) + cloudWrap) % cloudWrap) - 260 - cloudLead;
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
        ((((c.baseX - t * c.speed + pxBase * 0.26) % cloudWrap) + cloudWrap) % cloudWrap) - 260 - cloudLead;
      ctx.globalAlpha = c.alpha;
      ctx.drawImage(c.img, Math.round(cx), Math.round(c.y + pyBase * 0.26));
    }
    ctx.restore();

    // 5. Deep Midnight Sea Base + Far/Near Sculpted Glaciers + Horizon Ocean Plane
    const horizonY = Math.round(426 + pyBase * 0.34);
    ctx.fillStyle = '#050e24';
    ctx.fillRect(this.minX, horizonY + 8, this.maxX - this.minX, 420);

    this.drawFlatTiledStrip(
      ctx,
      assets.icebergsFar,
      horizonY - 122,
      136,
      80 - t * 1.4 + pxBase * 0.32,
    );

    if (art.horizonLoaded) {
      this.drawOrbitalWavePlane(ctx, art.horizonWaveImg, {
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

    if (this.showFlare) this.drawDistressFlare(ctx, t, horizonY, pxBase);
    this.drawSeaMist(ctx, t, horizonY, pxBase);

    if (includeMidSwells) {
      this.drawMidOceanSwells(ctx, t, tr);
    }
  }

  /**
   * Painterly Atlantic mid-ocean swells (`0.56x` & `0.72x` parallax). Drawn behind the foreground ship
   * on Title/Defeat, or *in front of* the distant horizon ship on Victory so rolling painted waves swallow her naturally.
   */
  public drawMidOceanSwells(ctx: CanvasRenderingContext2D, t: number, tr: TitleParallaxTransform): void {
    const art = this.art;
    if (!art.midLoaded) return;
    const { pxBase, pyBase } = tr;
    const horizonY = Math.round(426 + pyBase * 0.34);
    const moonX = 686 + Math.round(pxBase * 0.08);

    this.drawOrbitalWavePlane(ctx, art.midWaveImg, {
      baseY: horizonY + 50,
      drawH: 256,
      scrollX: -t * 13.5 + pxBase * 0.56,
      orbitRx: 4.5,
      orbitRy: 2.8,
      swellFreq: 1.65,
      phase: 0.9,
      t,
    });

    this.drawMidSwellMoonGlints(ctx, moonX, horizonY + 58, t, pxBase);
    this.drawLowerSwell(ctx, t, horizonY, pxBase);
  }

  /** Exact scene-space Y of the upper `ocean_layer_mid.png` painted wave crest at `worldX`. */
  public getUpperMidWaveSurfaceY(worldX: number, t: number, tr: TitleParallaxTransform): number {
    const art = this.art;
    const horizonY = Math.round(426 + tr.pyBase * 0.34);
    const baseY = horizonY + 50;
    const iw = art.midWaveImg.naturalWidth || 1376;
    const ih = art.midWaveImg.naturalHeight || 260;
    const orbX = Math.cos(t * 1.65 + 0.9) * 4.5;
    const orbY = Math.sin(t * 1.65 + 0.9) * 2.8;
    const wrappedX = ((Math.round(-t * 13.5 + tr.pxBase * 0.56 + orbX) % iw) + iw) % iw;
    const destY = Math.round(baseY + orbY);
    if (!art.midCrestY || art.midCrestY.length !== iw) {
      return destY + 34;
    }
    const imgX = (((Math.round(worldX) - wrappedX) % iw) + iw) % iw;
    return destY + Math.round((art.midCrestY[imgX] * 256) / ih);
  }

  /** The lower of the two mid-ocean swell planes behind the ship. */
  private drawLowerSwell(ctx: CanvasRenderingContext2D, t: number, horizonY: number, pxBase: number): void {
    this.drawOrbitalWavePlane(ctx, this.art.midWaveImg, {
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

  /**
   * Only the lower mid-ocean swell, where the backdrop draws it, with nothing behind it.
   * Laid over a flooding ship's rooms.
   */
  public drawFloodSwell(ctx: CanvasRenderingContext2D, t: number, tr: TitleParallaxTransform): void {
    if (this.art.midLoaded) this.drawLowerSwell(ctx, t, Math.round(426 + tr.pyBase * 0.34), tr.pxBase);
  }

  /**
   * Every half minute a red distress flare goes up beyond the deck, hangs, drifts and fades. (It is
   * placed where the sky is open; the horizon itself is hidden by the deck on that side.)
   */
  private drawDistressFlare(ctx: CanvasRenderingContext2D, t: number, horizonY: number, pxBase: number): void {
    const flareX = Math.round(902 + pxBase * 0.36);
    const y = horizonY - 2 + Math.round(Math.sin(t * 0.9) * 1.5);
    ctx.save();

    const life = (t % 31) / 31;
    if (life < 0.34) {
      const rise = Math.min(1, life / 0.07);
      const hang = Math.max(0, (life - 0.07) / 0.27);
      const fx = flareX + 6 + hang * -46 + Math.sin(hang * 9) * 4;
      const fy = y - 22 - (1 - (1 - rise) * (1 - rise)) * 168 + hang * 78;
      const a = life < 0.07 ? 1 : 1 - hang;
      const glow = ctx.createRadialGradient(fx, fy, 1, fx, fy, 46);
      glow.addColorStop(0, `rgba(255, 120, 110, ${0.55 * a})`);
      glow.addColorStop(0.4, `rgba(248, 70, 70, ${0.2 * a})`);
      glow.addColorStop(1, 'rgba(248, 70, 70, 0)');
      ctx.fillStyle = glow;
      ctx.fillRect(fx - 46, fy - 46, 92, 92);
      ctx.fillStyle = `rgba(255, 236, 220, ${a})`;
      ctx.fillRect(Math.round(fx) - 2, Math.round(fy) - 2, 4, 4);
      // Smoke trail on the way up, sparks on the way down.
      for (let i = 1; i <= 7; i++) {
        const ta = a * (1 - i / 8) * 0.5;
        ctx.fillStyle = life < 0.07 ? `rgba(255, 190, 170, ${ta})` : `rgba(255, 140, 120, ${ta * 0.7})`;
        ctx.fillRect(Math.round(fx + (life < 0.07 ? -i * 0.6 : i * 2.2)), Math.round(fy + (life < 0.07 ? i * 9 : -i * 5)), 2, 2);
      }
    }
    ctx.restore();
  }

  /** Thin mist lying on the water in front of the icebergs, drifting slowly sideways. */
  private drawSeaMist(ctx: CanvasRenderingContext2D, t: number, horizonY: number, pxBase: number): void {
    const assets = getSharedPixelWaterAssets();
    const banks = [assets.cloudBankA, assets.cloudBankB, assets.cloudBankC];
    ctx.save();
    ctx.imageSmoothingEnabled = true;
    const span = this.maxX + 224 - this.minX;
    for (let i = 0; i < 6; i++) {
      const img = banks[i % banks.length];
      const speed = 5 + (i % 3) * 3;
      const w = img.width * 2.6;
      const h = img.height * 0.5;
      const x = ((((i * 380 + t * speed + pxBase * 0.5) % span) + span) % span) + this.minX - w * 0.5;
      const y = horizonY - 34 + (i % 3) * 22 + Math.sin(t * 0.3 + i) * 3;
      ctx.globalAlpha = 0.1 + (i % 2) * 0.05;
      ctx.drawImage(img, Math.round(x), Math.round(y), w, h);
    }
    ctx.restore();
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

  private buildSternRoller(): HTMLCanvasElement {
    const foreWaveImg = this.art.foreWaveImg;
    const sx = 150;
    const sw = 540;
    const sh = foreWaveImg.naturalHeight || 256;
    const c = document.createElement('canvas');
    c.width = sw;
    c.height = sh;
    const g = c.getContext('2d')!;
    g.imageSmoothingEnabled = false;
    g.drawImage(foreWaveImg, sx, 0, sw, sh, 0, 0, sw, sh);
    // Fade both sides to nothing so the breaker has no cut edges.
    const fade = g.createLinearGradient(0, 0, sw, 0);
    fade.addColorStop(0, 'rgba(0,0,0,0)');
    fade.addColorStop(0.1, 'rgba(0,0,0,1)');
    fade.addColorStop(0.72, 'rgba(0,0,0,1)');
    fade.addColorStop(1, 'rgba(0,0,0,0)');
    g.globalCompositeOperation = 'destination-in';
    g.fillStyle = fade;
    g.fillRect(0, 0, sw, sh);
    return c;
  }

  /**
   * The ship art stops along a diagonal at the stern (its lower-left). Two painted layers hide that:
   * a dark swell from the mid-ocean art whose surface follows the cut edge, and in front of it one
   * big breaker from the foreground art curling over the stern tip. Both ride with the ship, and the
   * foreground wave planes drawn afterwards cover their lower halves.
   */
  private drawSternSwell(ctx: CanvasRenderingContext2D, t: number, shipOffsetX: number, shipOffsetY: number): void {
    const art = this.art;
    const ox = shipOffsetX * 0.9;
    const oy = shipOffsetY * 0.85;
    ctx.save();
    ctx.imageSmoothingEnabled = false;

    // 1. Swell: the mid-ocean texture drawn in thin columns, each slid down to follow the hull's edge.
    if (art.midLoaded) {
      const surface: Array<[number, number]> = [
        [this.minX, 604],
        [-60, 548],
        [60, 530],
        [150, 520],
        [215, 532],
        [280, 558],
        [350, 590],
        [420, 618],
        [490, 644],
        [570, 676],
        [680, 740],
      ];
      const iw = art.midWaveImg.naturalWidth || 1376;
      const ih = art.midWaveImg.naturalHeight || 260;
      const step = 4;
      const drift = t * 14;
      let seg = 0;
      const startX = surface[0][0];
      const endX = surface[surface.length - 1][0];

      // Batch the deep-water skirt beneath all columns into a single polygon fill instead of ~195 fillRect calls.
      ctx.beginPath();
      let startedPoly = false;
      let lastDx = Math.round(startX + ox);
      let maxBottom = 0;
      for (let x = startX; x < endX; x += step) {
        while (seg < surface.length - 2 && x >= surface[seg + 1][0]) seg++;
        const [x0, y0] = surface[seg];
        const [x1, y1] = surface[seg + 1];
        const u = (x - x0) / (x1 - x0);
        const heave = Math.sin(x * 0.02 - t * 1.6) * 5 + Math.sin(x * 0.047 + t * 2.2) * 2;
        const top = Math.round(y0 + (y1 - y0) * u * u * (3 - 2 * u) + heave + oy) - 26;
        const srcX = (((Math.round(x * 0.9 + drift) % iw) + iw) % iw) & ~1;
        const dx = Math.round(x + ox);
        ctx.drawImage(art.midWaveImg, Math.min(srcX, iw - step), 0, step, ih, dx, top, step, ih + 40);
        const skirtY = top + ih + 38;
        if (!startedPoly) {
          ctx.moveTo(dx, skirtY);
          startedPoly = true;
        } else {
          ctx.lineTo(dx, skirtY);
        }
        lastDx = dx + step;
        if (skirtY + 300 > maxBottom) maxBottom = skirtY + 300;
      }
      if (startedPoly) {
        ctx.lineTo(lastDx, maxBottom);
        ctx.lineTo(Math.round(startX + ox), maxBottom);
        ctx.closePath();
        ctx.fillStyle = '#0a2350';
        ctx.fill();
      }
    }

    // 2. Breaker: one painted roller curling over the stern tip, bobbing on a slow orbit.
    if (art.foreLoaded) {
      art.sternRoller ??= this.buildSternRoller();
      const scale = 1.18;
      const w = Math.round(art.sternRoller.width * scale);
      const h = Math.round(art.sternRoller.height * scale);
      const bx = Math.round(-96 + ox + Math.cos(t * 1.25) * 7);
      const by = Math.round(492 + oy + Math.sin(t * 1.25) * 5);
      ctx.drawImage(art.sternRoller, bx, by, w, h);
      ctx.fillStyle = '#0c2d63';
      ctx.fillRect(bx + 40, by + h - 2, w - 200, 120);

      // Spray thrown up where the crest meets the hull.
      for (let i = 0; i < 9; i++) {
        const life = (t * 0.9 + i * 0.37) % 1;
        const sxp = bx + 250 + i * 13 + Math.sin(i * 2.3) * 10 + life * 14;
        const syp = by + 36 - Math.sin(life * Math.PI) * (22 + (i % 4) * 9);
        ctx.fillStyle = `rgba(236, 250, 255, ${(1 - life) * 0.85})`;
        const size = i % 3 === 0 ? 4 : 2;
        ctx.fillRect(Math.round(sxp / 2) * 2, Math.round(syp / 2) * 2, size, size);
      }
    }
    ctx.restore();
  }

  public drawHullContactAndForegroundWaves(
    ctx: CanvasRenderingContext2D,
    t: number,
    tr: TitleParallaxTransform,
    withShip = true,
  ): void {
    const { pxBase, pyBase, shipOffsetX, shipOffsetY } = tr;
    if (withShip) this.drawShipContact(ctx, t, shipOffsetX, shipOffsetY);
    this.drawForegroundSea(ctx, t, pxBase, pyBase);
  }

  /** Porthole shimmer, the stern swell and the surf cushions: everything that hugs the title ship. */
  private drawShipContact(ctx: CanvasRenderingContext2D, t: number, shipOffsetX: number, shipOffsetY: number): void {
    const art = this.art;

    // 1. Subtle Warm Golden Porthole Shimmer on the Dark Waterline Below the Hull (cached sprite, 0 per-frame gradients)
    const portholeXs = [558, 601, 649, 707, 766, 832, 902, 1080];
    art.portholeGlow ??= buildPortholeGlow();
    ctx.save();
    for (let i = 0; i < portholeXs.length; i++) {
      const basePx = portholeXs[i] + shipOffsetX;
      const basePy = 652 + shipOffsetY * 0.65 + (i === 7 ? -10 : 0);
      ctx.globalAlpha = 0.18 + 0.06 * Math.sin(t * 2.8 + i * 1.3);
      ctx.drawImage(art.portholeGlow, basePx - 16, basePy - 6);
    }
    ctx.restore();

    // 2a. A swell breaking over the stern, so the ship sinks into water instead of ending at a cut edge
    this.drawSternSwell(ctx, t, shipOffsetX, shipOffsetY);

    // 2. Painterly Stern & Bow Seafoam Surge Cushions Hugging the Hull Waterline
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    if (art.sternSurfLoaded) {
      const sw = 236;
      const sh = 96;
      const sx = Math.round(256 + shipOffsetX * 0.92 + Math.cos(t * 2.1) * 5);
      const sy = Math.round(608 + shipOffsetY * 0.85 + Math.sin(t * 2.1) * 3);
      ctx.globalAlpha = 0.9;
      ctx.drawImage(art.sternSurfImg, sx, sy, sw, sh);
    }
    if (art.bowSurfLoaded) {
      const bw = 278;
      const bh = 108;
      const bx = Math.round(1078 + shipOffsetX * 0.95 + Math.cos(t * 2.35 + 1.2) * 6);
      const by = Math.round(628 + shipOffsetY * 0.88 + Math.sin(t * 2.35 + 1.2) * 3.5);
      ctx.globalAlpha = 0.94;
      ctx.drawImage(art.bowSurfImg, bx, by, bw, bh);
    }
    ctx.restore();
  }

  /** The two rolling wave planes nearest the viewer, with sparkle on their crests. */
  private drawForegroundSea(ctx: CanvasRenderingContext2D, t: number, pxBase: number, pyBase: number): void {
    const art = this.art;
    // 3. Secondary Foreground Atlantic Swell Plane (`ocean_layer_mid.png` at 0.96x Parallax)
    const midFgBaseY = Math.round(644 + pyBase * 0.86);
    if (art.midLoaded) {
      ctx.save();
      ctx.globalAlpha = 0.92;
      this.drawOrbitalWavePlane(ctx, art.midWaveImg, {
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
    if (art.foreLoaded) {
      this.drawOrbitalWavePlane(ctx, art.foreWaveImg, {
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
    // Soft atmospheric silver-cyan horizon glow right below the crescent moon (cached sprite)
    const pathX = Math.round(moonX + pxBase * 0.22);
    this.art.moonPathGlow ??= buildMoonPathGlow();
    ctx.drawImage(this.art.moonPathGlow, pathX - 155, horizonY - 10);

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
    for (let x = wrappedX - iw - iw; x < this.maxX + 20; x += iw) {
      if (x + iw < this.minX - 20) continue;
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
    const lead = Math.ceil((128 - this.minX) / tw) + 1;
    for (let x = wrapped - tw * lead; x < this.maxX + 14; x += tw) {
      ctx.drawImage(tile, x, y, tw, drawH);
    }
  }

  private drawPixelCrescentMoon(ctx: CanvasRenderingContext2D, cx: number, cy: number): void {
    this.art.moonSprite ??= buildMoonSprite();
    ctx.drawImage(this.art.moonSprite, cx - 100, cy - 100);
  }
}
