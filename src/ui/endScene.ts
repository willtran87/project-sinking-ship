import type { ManagerId } from '../core/rules';
import { TitleParallaxBackdrop, type TitleParallaxTransform } from '../visuals/TitleParallaxBackdrop';

/** The painted scene's size, in scene pixels. */
const SCENE_W = 1376;
const SCENE_H = 768;
/** The middle of the action (the ship and the helicopter, about y 120 to 560), in scene pixels. */
const ACTION_MID_Y = 340;
/** Most of the scene's width a tall window may crop, half off each side. */
const END_MAX_SIDE_CROP = 0.08;

/**
 * The living scene behind the career result, on the same sea and sky as the title.
 *  - Lost: the ship, with nobody left aboard, is already standing on her stern, bow high, and
 *    keeps sliding under.
 *  - Won: the player flies off in the helicopter, sitting in the open door with a fan of
 *    banknotes, more trailing behind, while the ship goes down bow-up on the horizon.
 */
export class EndScene {
  private canvas = document.createElement('canvas');
  private ctx: CanvasRenderingContext2D | null = null;
  private parallax = new TitleParallaxBackdrop();
  private ship = new Image();
  private lights = new Image();
  private sirens = new Image();
  private aiSign = new Image();
  /** Compact 4x-downsampled (344x192) alpha mask of `end_ship_hull.webp` for hull-accurate distant wake. */
  private shipMask: Uint8Array | null = null;
  /** The helicopter with its door open and nobody in it. */
  private heli = new Image();
  /** The winner, seated: banknotes at the shoulder (a) and thrust overhead (b). */
  private seat: Record<'a' | 'b', HTMLImageElement> = { a: new Image(), b: new Image() };
  private raf = 0;
  private running = false;
  private won = false;
  private me: ManagerId | null = null;
  private started = 0;
  private last = 0;
  /**
   * The open band between the result's banner and its podium, in window pixels: in a window taller
   * than the scene the ship and helicopter are placed in it (see place). Measured on a resize and while
   * the page settles in, not every frame (reading the layout makes the browser lay the page out).
   */
  private band: { top: number; bottom: number } | null = null;
  private bandDirty = true;
  private assetsLoaded = false;
  private vignetteGrad: CanvasGradient | null = null;
  private vignetteW = 0;
  private vignetteH = 0;
  private onResizeBound: () => void;

  constructor() {
    this.onResizeBound = () => (this.bandDirty = true);
    window.addEventListener('resize', this.onResizeBound);
    this.canvas.className = 'end-scene';
    this.canvas.setAttribute('aria-hidden', 'true');
    this.parallax.showFlare = false;
  }

  /** Lazily fetch end-scene ship layers on first career result instead of eagerly at page load. */
  private ensureAssets(): void {
    if (this.assetsLoaded) return;
    this.assetsLoaded = true;
    // Clean decoupled full-keel hull + shared Title Screen lighting, siren, and neon AI layers
    // so she can be lifted and tilted clear of the water with zero baked halo noise.
    this.ship.onload = () => this.buildShipMask();
    this.ship.src = 'assets/world/end_ship_hull.webp';
    this.lights.src = 'assets/world/end_ship_lights.webp';
    this.sirens.src = 'assets/world/title_ship_sirens.webp';
    this.aiSign.src = 'assets/world/title_ship_ai.webp';
  }

  start(won: boolean, me: ManagerId): void {
    if (this.running && this.won === won && this.me === me) return;
    this.ensureAssets();
    this.won = won;
    this.me = me;
    this.seat = { a: new Image(), b: new Image() };
    if (won) {
      this.heli.src = 'assets/sprites/heli_empty.webp';
      for (const k of ['a', 'b'] as const) this.seat[k].src = `assets/sprites/${me}_seat_${k}.webp`;
    }
    if (!this.canvas.isConnected) document.body.prepend(this.canvas);
    this.canvas.style.display = '';
    this.started = performance.now();
    this.last = this.started;
    this.bandDirty = true;
    if (this.running) return;
    this.running = true;
    const loop = (now: number) => {
      if (!this.running) return;
      this.frame((now - this.started) / 1000, Math.min(0.05, (now - this.last) / 1000));
      this.last = now;
      this.raf = requestAnimationFrame(loop);
    };
    this.raf = requestAnimationFrame(loop);
  }

  stop(): void {
    this.running = false;
    cancelAnimationFrame(this.raf);
    this.canvas.style.display = 'none';
  }

  dispose(): void {
    this.stop();
    window.removeEventListener('resize', this.onResizeBound);
    this.canvas.width = 0;
    this.canvas.height = 0;
    this.canvas.remove();
    this.shipMask = null;
    this.vignetteGrad = null;
  }

  private noise(n: number): number {
    const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
    return x - Math.floor(x);
  }

  private buildShipMask(): void {
    const mw = 344;
    const mh = 192;
    const c = document.createElement('canvas');
    c.width = mw;
    c.height = mh;
    const g = c.getContext('2d', { willReadFrequently: true });
    if (!g) return;
    g.drawImage(this.ship, 0, 0, mw, mh);
    const d = g.getImageData(0, 0, mw, mh).data;
    const mask = new Uint8Array(mw * mh);
    for (let i = 0; i < mw * mh; i++) {
      mask[i] = d[i * 4 + 3] > 110 ? 1 : 0;
    }
    this.shipMask = mask;
    c.width = 0;
    c.height = 0;
  }

  private ready(img: HTMLImageElement): boolean {
    return img.complete && img.naturalWidth > 0;
  }

  private frame(t: number, dt: number): void {
    const cssW = window.innerWidth;
    const cssH = window.innerHeight;
    const dpr = Math.min(2, Math.max(1, window.devicePixelRatio || 1));
    const w = Math.round(cssW * dpr);
    const h = Math.round(cssH * dpr);
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
    }
    const ctx = (this.ctx ??= this.canvas.getContext('2d', { alpha: false }));
    if (!ctx) return;

    const { scale, offX, offY } = this.place(cssW, cssH, t);
    const view = { x: -offX / scale, y: -offY / scale, w: cssW / scale, h: cssH / scale };
    this.parallax.setExtents(view.x - 40, view.y - 40, view.x + view.w + 40);
    const tr = this.parallax.stepAndComputeTransform(t, dt);
    const flash = this.lightning(t);

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#040814';
    ctx.fillRect(0, 0, w, h);
    ctx.setTransform(dpr * scale, 0, 0, dpr * scale, dpr * offX, dpr * offY);
    ctx.imageSmoothingEnabled = false;

    this.parallax.drawBackgroundAndBehindShipOcean(ctx, t, tr, !this.won);
    this.drawBolt(ctx, flash, view);
    if (this.won) {
      this.drawDistantShip(ctx, t);
      this.parallax.drawMidOceanSwells(ctx, t, tr);
      this.drawDistantShipWake(ctx, t, tr);
    } else {
      this.drawSinkingShip(ctx, t);
    }
    this.parallax.drawHullContactAndForegroundWaves(ctx, t, tr, false);
    // A tall window that lifts the scene off its bottom edge: deep water below the painted sea, the
    // nearest waves fading down into it so there is no edge where the painting stops.
    const below = view.y + view.h - SCENE_H;
    if (below > 0) {
      const fade = 110;
      const deep = ctx.createLinearGradient(0, SCENE_H - fade, 0, SCENE_H + below);
      deep.addColorStop(0, 'rgba(13, 31, 63, 0)');
      deep.addColorStop(fade / (fade + below), '#0d1f3f');
      deep.addColorStop(1, '#050a18');
      ctx.fillStyle = deep;
      ctx.fillRect(view.x, SCENE_H - fade, view.w, below + fade);
    }
    if (this.won) this.drawEscape(ctx, t, dpr * scale);
    else this.drawFoam(ctx, t);
    this.drawRain(ctx, t, view);
    if (flash.level > 0.01) {
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = `rgba(170, 205, 255, ${flash.level * (this.won ? 0.12 : 0.22)})`;
      ctx.fillRect(view.x, view.y, view.w, view.h);
      ctx.globalCompositeOperation = 'source-over';
    }

    // Darken the corners a little (cached radial gradient rebuilt only on canvas resize).
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    if (!this.vignetteGrad || this.vignetteW !== w || this.vignetteH !== h) {
      const shade = ctx.createRadialGradient(w / 2, h * 0.42, h * 0.4, w / 2, h * 0.42, Math.hypot(w, h) * 0.62);
      shade.addColorStop(0, 'rgba(2, 4, 12, 0)');
      shade.addColorStop(1, 'rgba(2, 4, 12, 0.55)');
      this.vignetteGrad = shade;
      this.vignetteW = w;
      this.vignetteH = h;
    }
    ctx.fillStyle = this.vignetteGrad;
    ctx.fillRect(0, 0, w, h);
  }

  /**
   * Where the painted scene sits. A window about as wide as the scene or wider: fitted to its height
   * with the sea along the bottom edge, as on the voyage screen. A taller one (a portrait monitor)
   * would blow the scene up until only a corner of the ship or helicopter showed, so it is fitted to the
   * width instead (at most a little of each side cropped), and lifted so the action, the ship and the
   * helicopter, sits in the open band between the banner and the podium; deep water fills below.
   */
  private place(cssW: number, cssH: number, t: number): { scale: number; offX: number; offY: number } {
    // Fitted to the height while that crops no more than END_MAX_SIDE_CROP (16:9 and wider, and
    // phones, whose result is a scrolling page over the scene); below that ratio the two fits meet.
    if (cssW <= 900 || cssW / cssH >= (SCENE_W / SCENE_H) * (1 - END_MAX_SIDE_CROP)) return TitleParallaxBackdrop.frame(cssW, cssH);
    // The page slides in over its first moments: measure until it has settled, then only on a resize.
    if (this.bandDirty || t < 1.8) {
      this.bandDirty = false;
      const banner = document.querySelector('.final .final-banner')?.getBoundingClientRect();
      const bottom = document.querySelector('.final .final-bottom')?.getBoundingClientRect();
      this.band = banner && bottom ? { top: banner.bottom, bottom: Math.min(cssH, bottom.top) } : null;
    }
    const scale = Math.min(cssH / SCENE_H, cssW / SCENE_W / (1 - END_MAX_SIDE_CROP));
    const anchored = cssH - SCENE_H * scale;
    // A little below the band's middle: the open sky above reads better than open water below.
    const mid = this.band && this.band.bottom > this.band.top ? this.band.top + (this.band.bottom - this.band.top) * 0.6 : cssH * 0.55;
    return { scale, offX: (cssW - SCENE_W * scale) / 2, offY: Math.min(anchored, mid - ACTION_MID_Y * scale) };
  }

  /** 0 at the start, easing to 1 as the ship settles into its final position. */
  private sinkProgress(t: number, seconds: number): number {
    const u = Math.min(1, t / seconds);
    return u * u * (3 - 2 * u);
  }

  /** A strike every nine seconds or so: which one, how far into it, and how bright. */
  private lightning(t: number): { k: number; local: number; level: number } {
    const k = Math.floor(t / 9);
    const local = t - (k * 9 + 1.5 + this.noise(k) * 5);
    if (local < 0 || local > 0.6) return { k, local: -1, level: 0 };
    return { k, local, level: Math.max(Math.exp(-local * 13), local > 0.13 ? Math.exp(-(local - 0.13) * 16) * 0.75 : 0) };
  }

  private drawBolt(
    ctx: CanvasRenderingContext2D,
    s: { k: number; local: number; level: number },
    v: { x: number; y: number; w: number; h: number },
  ): void {
    if (s.local < 0 || s.local > 0.24) return;
    let x = v.x + v.w * (0.1 + this.noise(s.k * 3 + 1) * 0.8);
    if (Math.abs(x - 686) < 90) x += 180;
    let y = v.y + 6;
    const endY = 372 + this.noise(s.k * 3 + 2) * 30;
    const stepY = (endY - y) / 11;
    ctx.beginPath();
    ctx.moveTo(x, y);
    for (let i = 1; i <= 11; i++) {
      x += (this.noise(s.k * 17 + i) - 0.5) * 64;
      y += stepY;
      ctx.lineTo(Math.round(x / 2) * 2, Math.round(y / 2) * 2);
    }
    const a = Math.min(1, s.level * 1.4);
    ctx.lineJoin = 'miter';
    ctx.strokeStyle = `rgba(125, 190, 255, ${a * 0.22})`;
    ctx.lineWidth = 9;
    ctx.stroke();
    ctx.strokeStyle = `rgba(224, 242, 254, ${a})`;
    ctx.lineWidth = 3;
    ctx.stroke();
  }

  /**
   * Shared clean multi-layer ship renderer for both Defeat (foreground) and Victory (distant horizon):
   * full-keel hull + decoupled cabin/porthole lights + 4 emergency beacons + buzzing rooftop AI sign.
   */
  private drawStyledShip(ctx: CanvasRenderingContext2D, t: number, distant: boolean): void {
    ctx.drawImage(this.ship, 0, 0, 1376, 768);

    // 1. Crisp decoupled cabin windows, bridge panes & brass portholes (subtle generator brownout sag)
    if (this.ready(this.lights)) {
      const sag = Math.sin(t * 1.7) > 0.94 && Math.floor(t * 15) % 2 === 0 ? 0.62 : 1;
      ctx.save();
      ctx.globalAlpha = (0.9 + 0.1 * Math.sin(t * 2.1)) * sag;
      ctx.drawImage(this.lights, 189, 269);
      ctx.restore();
    }

    // 2. Decoupled emergency sirens & masthead strobe + clean additive radial glow
    const sx0 = 183;
    const sy0 = 161;
    const radBoost = distant ? 1.35 : 1;
    const beacons = [
      { cx: 432, cy: 165, box: [415, 145, 30, 30] as const, speed: 4.6, phase: 0, rad: 16 * radBoost },
      { cx: 189, cy: 522, box: [183, 496, 24, 34] as const, speed: 6.4, phase: 0, rad: 25 * radBoost },
      { cx: 466, cy: 404, box: [446, 386, 38, 38] as const, speed: 6.4, phase: 2.1, rad: 28 * radBoost },
      { cx: 718, cy: 276, box: [700, 250, 29, 40] as const, speed: 6.4, phase: 4.2, rad: 28 * radBoost },
    ];
    for (const bc of beacons) {
      const pulse = Math.max(0, Math.sin(t * bc.speed + bc.phase));
      if (this.ready(this.sirens) && pulse > 0.04) {
        ctx.save();
        ctx.globalAlpha = Math.min(1, 0.25 + pulse * 0.85);
        const [bx, by, bw, bh] = bc.box;
        ctx.drawImage(this.sirens, bx - sx0, by - sy0, bw, bh, bx, by, bw, bh);
        ctx.restore();
      }
      if (pulse > 0.16) {
        const ga = (pulse - 0.16) / 0.84;
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        const grad = ctx.createRadialGradient(bc.cx, bc.cy, 1.5, bc.cx, bc.cy, bc.rad);
        grad.addColorStop(0, `rgba(255, 165, 165, ${0.65 * ga})`);
        grad.addColorStop(0.5, `rgba(239, 68, 68, ${0.28 * ga})`);
        grad.addColorStop(1, 'rgba(239, 68, 68, 0)');
        ctx.fillStyle = grad;
        ctx.fillRect(bc.cx - bc.rad, bc.cy - bc.rad, bc.rad * 2, bc.rad * 2);
        ctx.restore();
      }
    }

    // 3. Decoupled rooftop `AI` neon billboard + clean tilted cyan aura & roof spill (buzzing as she sinks)
    const buzz = Math.sin(t * 3.4) > 0.92 && Math.floor(t * 22) % 2 === 0 ? 0.42 : 1;
    const breath = 0.82 + 0.18 * Math.sin(t * 2.2);
    const pulse = 0.24 * breath * buzz;

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';

    ctx.save();
    ctx.translate(583.5, 277.5);
    ctx.rotate(-0.42);
    ctx.scale(1, 0.68);
    const halo = ctx.createRadialGradient(0, 0, 8, 0, 0, 78 * (distant ? 1.15 : 1));
    halo.addColorStop(0, `rgba(103, 232, 249, ${pulse})`);
    halo.addColorStop(0.5, `rgba(56, 189, 248, ${pulse * 0.45})`);
    halo.addColorStop(0.82, `rgba(168, 85, 247, ${pulse * 0.14})`);
    halo.addColorStop(1, 'rgba(168, 85, 247, 0)');
    ctx.fillStyle = halo;
    ctx.fillRect(-92, -92, 184, 184);
    ctx.restore();

    ctx.save();
    ctx.translate(608, 319);
    ctx.rotate(-0.34);
    ctx.scale(1, 0.22);
    const spill = ctx.createRadialGradient(0, 0, 4, 0, 0, 68);
    spill.addColorStop(0, `rgba(103, 232, 249, ${pulse * 0.62})`);
    spill.addColorStop(1, 'rgba(103, 232, 249, 0)');
    ctx.fillStyle = spill;
    ctx.fillRect(-72, -72, 144, 144);
    ctx.restore();

    ctx.restore();

    if (this.ready(this.aiSign)) {
      ctx.save();
      ctx.globalAlpha = Math.min(1, 0.92 * buzz + 0.08 * breath);
      ctx.drawImage(this.aiSign, 532, 232);
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = 0.26 * breath * buzz;
      ctx.drawImage(this.aiSign, 532, 232);
      ctx.restore();
    }
  }

  /**
   * Lost: she is already standing on her stern when the screen opens, and slides under from there,
   * heaving as she goes.
   */
  private drawSinkingShip(ctx: CanvasRenderingContext2D, t: number): void {
    if (!this.ready(this.ship)) return;
    const p = this.sinkProgress(t, 34);
    const heave = Math.sin(t * 1.1) * 4 + Math.sin(t * 0.47) * 3;
    const angle = 0.36 + 0.24 * p + Math.sin(t * 0.8) * 0.008;
    ctx.save();
    ctx.translate(340, 650 + 150 + 250 * p + heave);
    ctx.rotate(-angle);
    ctx.scale(1.08, 1.08);
    ctx.translate(-340, -650);
    this.drawStyledShip(ctx, t, false);
    ctx.restore();
    ctx.imageSmoothingEnabled = false;
  }

  /** Lost: churned foam, spray and rising bubbles where the hull meets the water. */
  private drawFoam(ctx: CanvasRenderingContext2D, t: number): void {
    const p = this.sinkProgress(t, 34);
    for (let i = 0; i < 46; i++) {
      const life = (t * (0.5 + this.noise(i) * 0.6) + this.noise(i + 40)) % 1;
      const x = 300 + this.noise(i + 10) * (520 + 160 * p) + Math.sin(t * 2 + i) * 6;
      const y = 672 - life * (30 + this.noise(i + 20) * 70);
      const size = 2 + Math.round(this.noise(i + 30) * 5);
      ctx.fillStyle = `rgba(224, 242, 254, ${(1 - life) * 0.8})`;
      ctx.fillRect(Math.round(x / 2) * 2, Math.round(y / 2) * 2, size, size);
    }
  }

  private distantShipPose(t: number): { tx: number; ty: number; angle: number; scale: number } {
    const p = this.sinkProgress(t, 44);
    return {
      tx: 250,
      ty: 650 + 110 * p + Math.sin(t * 1.2) * 2,
      angle: -(0.72 + 0.3 * p) + Math.sin(t * 0.7) * 0.01,
      scale: 0.42,
    };
  }

  private isDistantHullAt(
    wx: number,
    wy: number,
    pose: { tx: number; ty: number; angle: number; scale: number },
  ): boolean {
    if (!this.shipMask) return false;
    const dx = wx - pose.tx;
    const dy = wy - pose.ty;
    const ca = Math.cos(-pose.angle);
    const sa = Math.sin(-pose.angle);
    const sx = (dx * ca - dy * sa) / pose.scale + 330;
    const sy = (dx * sa + dy * ca) / pose.scale + 690;
    const mx = Math.floor(sx * 0.25);
    const my = Math.floor(sy * 0.25);
    if (mx < 0 || mx >= 344 || my < 0 || my >= 192) return false;
    return this.shipMask[my * 344 + mx] === 1;
  }

  /**
   * Won: the ship far behind, standing almost on end and slipping naturally behind the rolling
   * painted mid-ocean swells (no flat horizontal scissor cut!).
   */
  private drawDistantShip(ctx: CanvasRenderingContext2D, t: number): void {
    if (!this.ready(this.ship)) return;
    const pose = this.distantShipPose(t);
    ctx.save();
    // Safety clip well inside the opaque body of `ocean_layer_mid.png` so her keel never pokes below the swell
    ctx.beginPath();
    ctx.rect(-4000, -4000, 8000, 4000 + 558);
    ctx.clip();

    ctx.translate(pose.tx, pose.ty);
    ctx.rotate(pose.angle);
    ctx.scale(pose.scale, pose.scale);
    ctx.translate(-330, -690);
    this.drawStyledShip(ctx, t, true);
    ctx.restore();
  }

  /**
   * Won: wave-hugging pixel-art whitewater collar, dark suction boil, and rising spray drawn *over*
   * the painted mid-ocean swell strictly where the sinking hull pierces the moving wave crest.
   */
  private drawDistantShipWake(ctx: CanvasRenderingContext2D, t: number, tr: TitleParallaxTransform): void {
    if (!this.ready(this.ship) || !this.shipMask) return;
    const pose = this.distantShipPose(t);
    const PX = 2;
    const snap = (v: number) => Math.round(v / PX) * PX;

    // 1. Scan across the horizon band in 2px steps to find columns where the hull intersects the wave crest
    const hitCols: Array<{ x: number; y: number }> = [];
    for (let wx = 104; wx <= 484; wx += PX) {
      const wy = this.parallax.getUpperMidWaveSurfaceY(wx, t, tr);
      if (
        this.isDistantHullAt(wx, wy - 2, pose) ||
        this.isDistantHullAt(wx, wy + 4, pose)
      ) {
        hitCols.push({ x: wx, y: snap(wy) });
      }
    }
    if (hitCols.length < 3) return;

    const minX = hitCols[0].x;
    const maxX = hitCols[hitCols.length - 1].x;
    const span = Math.max(12, maxX - minX);

    // 2. Submerged dark-teal suction trough & swirling foam rings on the wave face right below the hull
    for (let i = 0; i < hitCols.length; i += 2) {
      const { x, y } = hitCols[i];
      const u = (x - minX) / span;
      const edgeTaper = Math.sin(Math.min(1, Math.max(0, u)) * Math.PI);
      if (edgeTaper < 0.08) continue;

      const churn = 0.5 + 0.5 * Math.sin(x * 0.09 - t * 3.8);
      // Dark sapphire hull shadow in the wave face
      ctx.fillStyle = `rgba(6, 24, 54, ${(0.46 * edgeTaper).toFixed(2)})`;
      ctx.fillRect(x, y + 2, PX * 2, snap(4 + edgeTaper * 8));

      // Broken turquoise boil streaks swirling beneath the surface
      if (churn > 0.35 && i % 4 === 0) {
        const depth = snap(4 + this.noise(i + Math.floor(t * 3)) * 10 * edgeTaper);
        ctx.fillStyle = `rgba(56, 189, 248, ${(0.36 * edgeTaper * churn).toFixed(2)})`;
        ctx.fillRect(x - PX, y + depth, PX * 3, PX);
      }

      // Sculpted 2-tone pixel whitewater collar riding the exact curved wave crest `y`
      const slap = Math.sin(x * 0.14 + t * 4.4) + Math.cos(x * 0.06 - t * 2.7) * 0.6;
      if (slap > -0.45) {
        const foamH = slap > 0.45 && edgeTaper > 0.35 ? PX * 2 : PX;
        ctx.fillStyle = `rgba(125, 211, 252, ${(0.72 * edgeTaper).toFixed(2)})`;
        ctx.fillRect(x, y, PX * 2, foamH);
        if (slap > 0.05) {
          ctx.fillStyle = `rgba(240, 249, 255, ${(0.88 * edgeTaper).toFixed(2)})`;
          ctx.fillRect(x, y - PX, PX * 2, PX);
        }
      }
    }

    // 3. Organic 2x2 pixel spray & escaping air-vent droplets rising from the sinking hull pocket
    for (let s = 0; s < 18; s++) {
      const frac = 0.08 + this.noise(s + 60) * 0.82;
      const idx = Math.min(hitCols.length - 1, Math.floor(frac * hitCols.length));
      const anchor = hitCols[idx];
      const period = 0.75 + this.noise(s + 90) * 0.65;
      const life = ((t / period) + this.noise(s + 120)) % 1;
      // Parabolic spray arc: shoots up out of the wave crest, drifts slightly downwind, and falls back
      const lift = (life * (1 - life) * 4) * (8 + this.noise(s + 150) * 16);
      const drift = (this.noise(s + 180) - 0.58) * 18 * life;
      const sx = snap(anchor.x + drift);
      const sy = snap(anchor.y - lift - 2);
      const alpha = (1 - life) * 0.82;
      if (alpha < 0.12) continue;
      ctx.fillStyle = s % 3 === 0 ? `rgba(240, 249, 255, ${alpha.toFixed(2)})` : `rgba(186, 230, 253, ${alpha.toFixed(2)})`;
      ctx.fillRect(sx, sy, PX, PX);
    }
  }

  /** The winner mostly sits and breathes, and every few seconds pumps the banknotes overhead. */
  private seatFrame(t: number): HTMLImageElement {
    const cycle = t % 5.2;
    const cheering = cycle < 1.6 && Math.floor(cycle / 0.28) % 2 === 0;
    return cheering && this.ready(this.seat.b) ? this.seat.b : this.seat.a;
  }

  /** Won: the helicopter with the player in the door, rotors turning, money trailing behind. */
  private drawEscape(ctx: CanvasRenderingContext2D, t: number, pxPerUnit: number): void {
    const img = this.heli;
    if (!this.ready(img)) return;
    const dw = 590;
    const dh = (img.naturalHeight / img.naturalWidth) * dw;
    const cx = 800 + Math.sin(t * 0.23) * 46;
    const cy = 262 + Math.sin(t * 0.9) * 10 + Math.sin(t * 0.37) * 6;
    const left = -dw / 2;
    const top = -dh / 2;

    // Banknotes shaken loose from the door, falling away behind.
    for (let i = 0; i < 24; i++) {
      const period = 4.5 + this.noise(i + 300) * 4;
      const life = (t / period + this.noise(i + 310)) % 1;
      const x = cx - 40 + life * (340 + this.noise(i + 320) * 320) + Math.sin(life * 11 + i * 1.9) * 20;
      const y = cy + 10 + life * life * (320 + this.noise(i + 330) * 170) + Math.sin(life * 8 + i * 2.6) * 12;
      const turn = Math.cos(life * 26 + i * 1.3);
      const nw = Math.max(3, Math.round(Math.abs(turn) * 18));
      const fade = life < 0.08 ? life / 0.08 : life > 0.8 ? (1 - life) / 0.2 : 1;
      ctx.globalAlpha = fade;
      ctx.fillStyle = turn > 0 ? '#5cf08f' : '#2fc56c';
      ctx.fillRect(Math.round(x - nw / 2), Math.round(y), nw, 9);
      if (nw > 8) {
        ctx.fillStyle = '#166534';
        ctx.fillRect(Math.round(x) - 2, Math.round(y) + 3, 4, 3);
      }
    }
    ctx.globalAlpha = 1;

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(-0.045 + Math.sin(t * 0.9 + 1) * 0.014);
    // The art is larger than it is drawn on most screens, so filter it when shrinking: that keeps
    // the outlines and the face clean instead of dropping pixels.
    const shrink = (dw / img.naturalWidth) * pxPerUnit < 1;
    ctx.imageSmoothingEnabled = shrink;
    if (shrink) ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, left, top, dw, dh);

    // The winner sits in the open doorway: their own sprite, so the face is theirs. Their seat is
    // set back inside the cabin, a little above the sill, with their legs hanging out over it. The
    // rear edge of the door hides anything behind it. They breathe: the upper body rises from the hips.
    const man = this.seatFrame(t);
    if (this.ready(man)) {
      const k = dw / img.naturalWidth;
      const door = { l: left + 232 * k, r: left + 327 * k, sill: top + 284 * k };
      const mh = dh * (man.naturalHeight / 435) * 0.7;
      const mw = (man.naturalWidth / man.naturalHeight) * mh;
      const hipX = (door.l + door.r) / 2 - 14 * k;
      const hipY = door.sill - 16 * k;
      const breath = Math.sin(t * 2.3);
      ctx.save();
      ctx.beginPath();
      ctx.rect(door.l, top - 240, left + dw - door.l, dh + 480);
      ctx.clip();
      ctx.translate(hipX, hipY);
      ctx.scale(1 + breath * 0.006, 1 + breath * 0.02);
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      // The hips sit about 38% of the way up the picture; the body's centre line is a third in.
      ctx.drawImage(man, -mw * 0.33, -mh * 0.62, mw, mh);
      ctx.restore();
      // The shadow of the cabin falls across the side of them that is furthest in.
      const shade = ctx.createLinearGradient(door.l, 0, door.l + (door.r - door.l) * 0.5, 0);
      shade.addColorStop(0, 'rgba(4, 8, 20, 0.5)');
      shade.addColorStop(1, 'rgba(4, 8, 20, 0)');
      ctx.fillStyle = shade;
      ctx.fillRect(door.l, top + 158 * k, (door.r - door.l) * 0.5, door.sill - (top + 158 * k));
    }
    ctx.imageSmoothingEnabled = false;

    // Main rotor, edge-on: a soft blur with two pairs of blades sweeping through it, centred on the
    // rotor head at the top of the mast (x 298, y 8 in heli_empty.png, which is 812 pixels wide).
    const art = dw / (img.naturalWidth || 812);
    const hubX = left + 298 * art;
    const hubY = top + 8 * art;
    const reach = 290;
    ctx.fillStyle = 'rgba(203, 213, 225, 0.14)';
    ctx.fillRect(hubX - reach, hubY - 4, reach * 2, 8);
    ctx.fillStyle = 'rgba(226, 232, 240, 0.24)';
    ctx.fillRect(hubX - reach + 12, hubY - 1, reach * 2 - 24, 3);
    for (let pair = 0; pair < 2; pair++) {
      const facing = Math.abs(Math.cos(t * 14 + pair * (Math.PI / 2)));
      const half = Math.round((reach * facing) / 2) * 2;
      if (half < 24) continue;
      ctx.fillStyle = `rgba(15, 23, 42, ${0.55 * facing})`;
      ctx.fillRect(hubX - half, hubY + 2, half * 2, 3);
      ctx.fillStyle = `rgba(226, 232, 240, ${0.45 + 0.4 * facing})`;
      ctx.fillRect(hubX - half, hubY - 2, half * 2, 4);
    }
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(hubX - 7, hubY - 6, 14, 10);
    ctx.fillStyle = '#94a3b8';
    ctx.fillRect(hubX - 4, hubY - 6, 8, 3);

    // Tail rotor, face-on on the painted tail hub (x 763, y 155 in 812x360 heli_empty.png):
    // a fast two-bladed tapered rotor with a fading motion streak and zero noisy disc outline.
    const tailX = left + 763 * art;
    const tailY = top + 155 * art;
    const tailR = 50 * art;
    ctx.save();
    ctx.translate(tailX, tailY);
    const turn = t * 25;
    const trail = [
      [0, 0.85],
      [-0.14, 0.5],
      [-0.28, 0.3],
      [-0.42, 0.15],
      [-0.56, 0.07],
    ] as const;
    for (const [lag, alpha] of trail) {
      ctx.save();
      ctx.rotate(turn + lag);
      ctx.fillStyle = `rgba(203, 213, 225, ${alpha})`;
      for (const side of [1, -1]) {
        ctx.beginPath();
        ctx.moveTo(side * 2.5, -2.2);
        ctx.lineTo(side * tailR, -1.1);
        ctx.lineTo(side * tailR, 1.1);
        ctx.lineTo(side * 2.5, 2.2);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }
    ctx.restore();
    ctx.fillStyle = '#64748b';
    ctx.beginPath();
    ctx.arc(tailX, tailY, 3.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#cbd5e1';
    ctx.fillRect(Math.round(tailX) - 1, Math.round(tailY) - 1, 2, 2);

    // Blinking red / green aviation strobes on tail fin and nose belly.
    if (Math.floor(t * 5) % 2 === 0) {
      ctx.fillStyle = '#ef4444';
      ctx.fillRect(Math.round(left + 786 * art), Math.round(top + 28 * art), 7, 7);
    } else {
      ctx.fillStyle = '#4ade80';
      ctx.fillRect(Math.round(left + 64 * art), Math.round(top + 286 * art), 7, 7);
    }
    ctx.restore();
  }

  private drawRain(ctx: CanvasRenderingContext2D, t: number, v: { x: number; y: number; w: number; h: number }): void {
    const slant = 0.3;
    const span = v.w + v.h * slant;
    ctx.beginPath();
    for (let i = 0; i < 180; i++) {
      const speed = 820 + this.noise(i) * 520;
      const len = 14 + this.noise(i + 400) * 16;
      const y = v.y + ((this.noise(i + 200) * v.h + t * speed) % (v.h + 60)) - 30;
      const x = v.x + ((this.noise(i + 100) * span + t * 40) % span) - (y - v.y) * slant + v.h * slant * 0.5;
      ctx.moveTo(x, y);
      ctx.lineTo(x - len * slant, y + len);
    }
    ctx.lineWidth = 1.6;
    ctx.strokeStyle = `rgba(176, 208, 255, ${this.won ? 0.14 : 0.3})`;
    ctx.stroke();
  }
}
