import { PixelSplash } from '../visuals/PixelSplash';
import { TitleParallaxBackdrop, type TitleParallaxTransform } from '../visuals/TitleParallaxBackdrop';

/** A fixed pseudo-random number in [0, 1) for each n, so each raindrop keeps its own speed and place. */
function noise01(n: number): number {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

/**
 * The rain, as on the title: slanting streaks, each with its own speed and length, in two depths. Far
 * rain is fine, faint and slower; near rain longer, brighter and faster. `perScreen` is how many streaks
 * fill a 1600 x 900 window (scaled to the window's area).
 */
const RAIN_LAYERS = [
  { perScreen: 160, speed: [560, 820], len: [9, 16], width: 1.2, color: 'rgba(170, 200, 250, 0.2)' },
  { perScreen: 150, speed: [880, 1360], len: [16, 32], width: 1.9, color: 'rgba(186, 214, 255, 0.32)' },
  { perScreen: 18, speed: [1300, 1700], len: [36, 56], width: 2.2, color: 'rgba(214, 232, 255, 0.4)' },
] as const;
const RAIN_SLANT = 0.3;

/**
 * The night sea and sky from the title screen, drawn full-window behind the voyage screen:
 * moon, aurora, clouds, icebergs and rolling waves. No ship; the voyage screen draws its own.
 * The voyage screen's ship rides this sea (see bobShip), and after a breach the sea's waves are also
 * laid over her rooms: see setFlood.
 */
export class SeaBackdrop {
  private canvas = document.createElement('canvas');
  private parallax = new TitleParallaxBackdrop();
  private raf = 0;
  private running = false;
  private started = performance.now();
  private last = performance.now();
  /**
   * The sea's waves again, full-window, above the ship but below the rest of the voyage screen. The
   * waves never move: this canvas shows them in front of the rooms, from the bottom of the window up to
   * a line that climbs with every breach (and never above the horizon). It is kept across the voyage
   * screen's redraws and re-attached each time.
   */
  private flood = document.createElement('canvas');
  /** How far up the rooms the sea is in front of them, as a share of their height: where it is heading, where it is, how fast. */
  private floodTarget = 0;
  private floodLevel = 0;
  private floodVel = 0;
  /** The first breach's level, by which the sea is in front all the way from the bottom of the window. */
  private floodFirst = 0.33;
  /** How strongly the sea shows over the rooms, 0 to 1: it fades in as it first comes over them. */
  private floodAlpha = 0;
  /** A breach waits for its card to land: the level to apply, and when. */
  private floodPending: { level: number; at: number } | null = null;
  /** The rooms' box on screen. Frozen while the ship goes down, so the line does not follow her under. */
  private roomsBox: DOMRect | null = null;
  /**
   * The rooms' and their labels' places on screen, and the bob the ship had when they were measured.
   * Reading the layout makes the browser bring every style up to date on the spot, so it is measured
   * only after the voyage screen is redrawn (and while the ship lurches); in between, the ship's own
   * bob is applied to these.
   */
  private labelBoxes: { x: number; y: number; w: number; h: number }[] = [];
  private measuredBob = { x: 0, y: 0, roll: 0 };
  /** The point the ship rolls about (her transform origin), on screen, when measured. */
  private shipPivot = { x: 0, y: 0 };
  private layoutDirty = true;
  /** Keep measuring every frame until then (the lurch after a burst moves the ship by animation). */
  private measureUntil = 0;
  /** Whether the voyage screen is shaking (a transformed parent moves the fixed flood canvas). */
  private shaking = false;
  /**
   * The ship riding the swell: how rough the sea is for her (eased towards 1 on a sound ship, 2 after
   * one breach and 3 after two, and 0 while she sinks), and the offset and roll last applied to her.
   */
  private bobRough = 1;
  private bob = { x: 0, y: 0, roll: 0 };
  /** The bob actually on the ship's style (this.bob is applied at the end of each frame). */
  private appliedBob = { x: 0, y: 0, roll: 0 };
  /** Which way the heave and the roll were last moving, to catch the moment each turns (a dip). */
  private bobDir = { y: 0, roll: 0 };
  /** The ship to give this frame's bob to, once the frame's layout reads are done. */
  private bobPending: HTMLElement | null = null;
  private reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  /** The pixel splash thrown up at the hull's corners on a breach: its droplets, and when the next starts. */
  private splashes = new PixelSplash();
  private splashAt: number | null = null;

  constructor() {
    this.parallax.showFlare = false;
    this.canvas.className = 'sea-backdrop';
    this.canvas.setAttribute('aria-hidden', 'true');
    this.flood.className = 'flood-sea';
    this.flood.setAttribute('aria-hidden', 'true');
    window.addEventListener('resize', () => (this.layoutDirty = true));
    // The screen's shake (the quake animation on .game) moves the flood canvas with it; it is placed
    // back over the window once when the shake starts, and put back when it ends.
    const onShake = (e: AnimationEvent, on: boolean) => {
      const game = e.target as HTMLElement;
      if (e.animationName !== 'quake' || !game.classList?.contains('game') || this.flood.parentElement !== game) return;
      this.shaking = on;
      if (on) {
        const frame = (game.offsetParent as HTMLElement | null)?.getBoundingClientRect();
        this.flood.style.left = `${-((frame?.left ?? 0) + game.offsetLeft)}px`;
        this.flood.style.top = `${-((frame?.top ?? 0) + game.offsetTop)}px`;
      } else {
        this.flood.style.left = '';
        this.flood.style.top = '';
      }
    };
    document.addEventListener('animationstart', (e) => onShake(e, true));
    document.addEventListener('animationend', (e) => onShake(e, false));
    document.addEventListener('animationcancel', (e) => onShake(e, false));
    window.addEventListener('pointermove', (e) => {
      this.parallax.setNormalizedPointer(
        (e.clientX / Math.max(1, window.innerWidth) - 0.5) * 2,
        (e.clientY / Math.max(1, window.innerHeight) - 0.5) * 2,
      );
    });
  }

  start(): void {
    if (this.running) return;
    this.running = true;
    if (!this.canvas.isConnected) document.body.prepend(this.canvas);
    this.canvas.style.display = '';
    this.last = performance.now();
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

  /**
   * Put the sea's waves over this voyage screen's rooms (or take it away with null), up to `level` of their
   * height. `firstLevel` is the first breach's level. `delayMs` holds a breach back until its card has
   * landed. A lower level than before (a new voyage) clears at once.
   */
  setFlood(game: HTMLElement | null, level: number, firstLevel: number, delayMs = 0): void {
    if (!game) {
      this.flood.remove();
      return;
    }
    if (this.flood.parentElement !== game) {
      game.prepend(this.flood);
      this.shaking = false;
      this.flood.style.left = '';
      this.flood.style.top = '';
    }
    // A redraw replaces the ship: give the new one the bob at once, so she does not jump for a frame.
    const ship = game.querySelector<HTMLElement>('.ship');
    if (ship) this.applyBob(ship);
    // The rooms may have moved: measure them again (for a while if she lurches).
    this.layoutDirty = true;
    if (ship?.classList.contains('lurch')) this.measureUntil = performance.now() + 1800;
    this.floodFirst = firstLevel;
    if (level < this.floodTarget) {
      this.floodTarget = this.floodLevel = level;
      this.floodVel = 0;
      this.floodPending = null;
      if (level <= 0) this.floodAlpha = 0;
    } else if (level > this.floodTarget && !(this.floodPending && this.floodPending.level === level)) {
      this.floodPending = { level, at: performance.now() + delayMs };
    }
  }

  /**
   * Throw white water up at both bottom corners of the hull, `delayMs` from now (when the ship lurches):
   * a burst of square pixels flung up and out that fall back into the sea, and foam along the waterline.
   */
  splash(delayMs: number): void {
    if (this.reducedMotion.matches) return;
    this.splashAt = performance.now() + delayMs;
  }

  /**
   * Ease the line towards its level (a critically damped spring: it glides up and settles without
   * overshooting, taking about two seconds), and fade the sea in as it first comes over the rooms.
   */
  private stepFlood(dt: number): void {
    if (this.floodPending && performance.now() >= this.floodPending.at) {
      this.floodTarget = this.floodPending.level;
      this.floodPending = null;
    }
    const k = 5;
    this.floodVel += ((this.floodTarget - this.floodLevel) * k - this.floodVel * 2 * Math.sqrt(k)) * dt;
    this.floodLevel += this.floodVel * dt;
    if (this.floodTarget > 0) this.floodAlpha = Math.min(1, this.floodAlpha + dt / 1.6);
  }

  /**
   * Ready the flood canvas for a frame: sized like the backdrop and cleared. (It is fixed to the
   * window; while the screen shakes it is placed back over the window, see the constructor.)
   */
  private prepFlood(): CanvasRenderingContext2D | null {
    const c = this.flood;
    if (c.width !== this.canvas.width || c.height !== this.canvas.height) {
      c.width = this.canvas.width;
      c.height = this.canvas.height;
    }
    const ctx = c.getContext('2d');
    if (!ctx) return null;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    ctx.clearRect(0, 0, c.width, c.height);
    return ctx;
  }

  /** The breach splash: start it when it is due, then move and draw every droplet (see PixelSplash). */
  private drawSplash(ctx: CanvasRenderingContext2D, game: HTMLElement, dt: number, dpr: number): void {
    const now = performance.now();
    if (this.splashAt !== null && now >= this.splashAt) {
      this.splashAt = null;
      const ship = game.querySelector<HTMLElement>('.ship');
      if (ship) {
        const r = ship.getBoundingClientRect();
        this.splashes.spawn(r.left + 30, r.bottom - 14, -1);
        this.splashes.spawn(r.right - 44, r.bottom - 14, 1);
      }
    }
    // The canvas covers the window from its top left (shaking with the screen when it shakes), so
    // screen positions are canvas positions.
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.splashes.step(ctx, dt);
  }

  /** Small splashes at the hull's corners as she rocks: `sides` -1 the left, 1 the right, 0 both. */
  private rockSplash(ship: HTMLElement, power: number, sides: number): void {
    const r = ship.getBoundingClientRect();
    if (sides <= 0) this.splashes.spawn(r.left + 30 + Math.random() * 40, r.bottom - 14, -1, power * (0.8 + Math.random() * 0.4));
    if (sides >= 0) this.splashes.spawn(r.right - 44 - Math.random() * 40, r.bottom - 14, 1, power * (0.8 + Math.random() * 0.4));
  }

  /**
   * Draw one of the sea's wave layers (the lower mid-ocean swell) on the flood canvas exactly where the
   * backdrop draws it, and keep only what lies below the line. `horizonY` is the top of the sea on
   * screen; the rest places the scene.
   */
  private drawFlood(ctx: CanvasRenderingContext2D, game: HTMLElement, t: number, tr: TitleParallaxTransform, horizonY: number, scale: number, offX: number, offY: number, dpr: number): void {
    const c = this.flood;
    const cssW = window.innerWidth;
    const cssH = window.innerHeight;
    const sinking = !!game.querySelector('.ship.sinking');
    if (!sinking && (this.layoutDirty || performance.now() < this.measureUntil)) this.measureLayout(game);
    const box = this.roomsBox;
    if (!box) return;
    // The line, on screen: from the bottom of the window up the rooms by the level (reached at the
    // first breach's level), and never above the sea's own horizon. The sea stays level while the
    // ship bobs in it, so her bob is taken back out.
    const level = Math.max(0, this.floodLevel);
    const roomsY = box.bottom - this.measuredBob.y - level * box.height;
    const lineY = Math.max(horizonY, cssH + (roomsY - cssH) * Math.min(1, level / this.floodFirst));

    ctx.setTransform(dpr * scale, 0, 0, dpr * scale, dpr * offX, dpr * offY);
    ctx.imageSmoothingEnabled = false;
    this.parallax.drawFloodSwell(ctx, t, tr);
    // Tint the waves lighter and greener than the sea behind, so they read as water in front of the
    // rooms rather than the rooms fading into the backdrop.
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalCompositeOperation = 'source-atop';
    ctx.fillStyle = 'rgba(96, 206, 226, 0.38)';
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.globalCompositeOperation = 'source-over';
    // Keep only what lies below the line, with a wide soft edge so the sea fades in rather than being
    // cut, all of it faded by how far it has come in (an ease-in-out on the fade).
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const feather = Math.max(36, box.height * 0.16);
    const a = this.floodAlpha * this.floodAlpha * (3 - 2 * this.floodAlpha);
    const g = ctx.createLinearGradient(0, lineY - feather, 0, lineY + feather);
    g.addColorStop(0, 'rgba(0, 0, 0, 0)');
    g.addColorStop(1, `rgba(0, 0, 0, ${a})`);
    ctx.globalCompositeOperation = 'destination-in';
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, cssW, cssH);
    ctx.globalCompositeOperation = 'source-over';

    // Keep the room names and status tags clear of the sea: they carry the game's information.
    // Not once she is sinking: they fade away then, and gaps in the water would show where they were.
    // Their places were measured with the ship at one bob; move them on by how she has bobbed since
    // (turned about her pivot by the change in roll, then shifted).
    if (sinking) return;
    const turn = ((this.bob.roll - this.measuredBob.roll) * Math.PI) / 180;
    const cos = Math.cos(turn);
    const sin = Math.sin(turn);
    const dx = this.bob.x - this.measuredBob.x;
    const dy = this.bob.y - this.measuredBob.y;
    const p = this.shipPivot;
    for (const r of this.labelBoxes) {
      const cx = r.x + r.w / 2 - p.x;
      const cy = r.y + r.h / 2 - p.y;
      const x = p.x + cx * cos - cy * sin + dx - r.w / 2;
      const y = p.y + cx * sin + cy * cos + dy - r.h / 2;
      if (y + r.h < lineY - feather) continue;
      ctx.clearRect(x - 2, y - 2, r.w + 4, r.h + 4);
    }
  }

  /** Measure where the rooms and their labels are on screen, and the bob she had then. */
  private measureLayout(game: HTMLElement): void {
    this.layoutDirty = false;
    const rooms = game.querySelector<HTMLElement>('.rooms');
    const ship = game.querySelector<HTMLElement>('.ship');
    if (!rooms || !ship) return;
    this.roomsBox = rooms.getBoundingClientRect();
    const s = ship.getBoundingClientRect();
    this.shipPivot = { x: s.left + s.width * 0.62, y: s.bottom };
    this.labelBoxes = [...game.querySelectorAll<HTMLElement>('.room .rname, .room .rtag')].map((label) => {
      const r = label.getBoundingClientRect();
      return { x: r.left, y: r.top, w: r.width, h: r.height };
    });
    this.measuredBob = { ...this.appliedBob };
  }

  /**
   * Lightning, as on the title: one strike roughly every 13 seconds, at an unpredictable moment. Returns
   * where this strike is in its life (`local`, or -1 between strikes) and how bright its flash is: a
   * sharp first flash, then a softer second one.
   */
  private lightningAt(t: number): { k: number; local: number; flash: number } {
    const k = Math.floor(t / 13);
    const local = t - (k * 13 + 4 + noise01(k) * 7);
    if (local < 0 || local > 0.6) return { k, local: -1, flash: 0 };
    const first = Math.exp(-local * 13);
    const second = local > 0.13 ? Math.exp(-(local - 0.13) * 16) * 0.75 : 0;
    return { k, local, flash: Math.max(first, second) };
  }

  /**
   * The bolt, as on the title: jagged, with one fork, from the top of the view down to just above the
   * horizon, in a different place each strike and kept clear of the moon. In scene coordinates;
   * `v` is the part of the scene the window shows.
   */
  private drawLightningBolt(ctx: CanvasRenderingContext2D, storm: { k: number; local: number; flash: number }, v: { x: number; y: number; w: number; h: number }): void {
    if (storm.local < 0 || storm.local > 0.24) return;
    let x = v.x + v.w * (0.12 + noise01(storm.k * 3 + 1) * 0.8);
    if (Math.abs(x - 686) < 90) x += 180;
    let y = v.y + 10;
    const endY = 372 + noise01(storm.k * 3 + 2) * 30;
    const pts: Array<[number, number]> = [[x, y]];
    const steps = 11;
    for (let i = 1; i <= steps; i++) {
      x += (noise01(storm.k * 17 + i) - 0.5) * 64;
      y += (endY - v.y - 10) / steps;
      pts.push([Math.round(x / 2) * 2, Math.round(y / 2) * 2]);
    }
    const fork = 4 + Math.floor(noise01(storm.k * 5) * 4);
    const branch: Array<[number, number]> = [pts[fork]];
    for (let i = 1; i <= 4; i++) {
      const [bx, by] = branch[i - 1];
      branch.push([bx + 22 + noise01(storm.k * 29 + i) * 26, by + 20 + noise01(storm.k * 31 + i) * 16]);
    }
    const a = Math.min(1, storm.flash * 1.4);
    const stroke = (line: Array<[number, number]>, width: number, colour: string) => {
      ctx.strokeStyle = colour;
      ctx.lineWidth = width;
      ctx.beginPath();
      line.forEach(([px, py], i) => (i ? ctx.lineTo(px, py) : ctx.moveTo(px, py)));
      ctx.stroke();
    };
    ctx.save();
    ctx.lineJoin = 'miter';
    stroke(pts, 9, `rgba(125, 190, 255, ${a * 0.22})`);
    stroke(pts, 3, `rgba(224, 242, 254, ${a})`);
    stroke(branch, 5, `rgba(125, 190, 255, ${a * 0.18})`);
    stroke(branch, 2, `rgba(224, 242, 254, ${a * 0.8})`);
    ctx.restore();
  }

  /** Rain over the whole window, drawn on top of the sea (and so still behind the voyage screen). */
  private drawRain(ctx: CanvasRenderingContext2D, t: number, cssW: number, cssH: number, dpr: number): void {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const area = (cssW * cssH) / (1600 * 900);
    const span = cssW + cssH * RAIN_SLANT;
    ctx.lineCap = 'round';
    RAIN_LAYERS.forEach((layer, li) => {
      const n = Math.round(layer.perScreen * area);
      const path = new Path2D();
      for (let i = 0; i < n; i++) {
        const seed = i + li * 1000;
        const speed = layer.speed[0] + noise01(seed) * (layer.speed[1] - layer.speed[0]);
        const len = layer.len[0] + noise01(seed + 400) * (layer.len[1] - layer.len[0]);
        const y = ((noise01(seed + 200) * cssH + t * speed) % (cssH + 80)) - 40;
        const x = ((noise01(seed + 100) * span + t * 40) % span) - y * RAIN_SLANT + cssH * RAIN_SLANT * 0.5;
        path.moveTo(x, y);
        path.lineTo(x - len * RAIN_SLANT, y + len);
      }
      ctx.lineWidth = layer.width;
      ctx.strokeStyle = layer.color;
      ctx.stroke(path);
    });
  }

  /**
   * Rock the ship on the swell: a slow heave, a gentle roll and a little sway, all on different
   * periods so the motion never repeats exactly. Each breach makes it bigger and adds a quicker, choppy
   * shake on top. Uses the ship's own `translate` and `rotate`, which add to the tilt and the lurch and
   * sinking animations on its `transform` instead of replacing them.
   */
  private bobShip(t: number, dt: number): void {
    const ship = this.flood.parentElement?.querySelector<HTMLElement>('.ship');
    if (!ship) return;
    const sinking = ship.classList.contains('sinking');
    const bursts = Number(ship.style.getPropertyValue('--sink')) || 0;
    const want = this.reducedMotion.matches || sinking ? 0 : 1 + Math.min(2, bursts);
    this.bobRough += (want - this.bobRough) * Math.min(1, dt * 0.7);
    const r = this.bobRough;
    const chop = Math.max(0, r - 1);
    const next = {
      x: Math.sin(t * 0.83 + 2.1) * 1.3 * r,
      y: Math.sin(t * 1.31) * 2.3 * r + Math.sin(t * 3.4 + 1.3) * 0.9 * chop,
      roll: Math.sin(t * 1.02 + 0.7) * 0.3 * r + Math.sin(t * 2.7 + 0.4) * 0.22 * chop,
    };
    // Small splashes as she rocks: when she bottoms out on a heave, at both corners; when she rolls
    // down onto one side, at that side's corner. Rougher seas slap harder (and, with the chop, more
    // often). None while she sinks, or with reduced motion.
    const dy = Math.sign(next.y - this.bob.y);
    const droll = Math.sign(next.roll - this.bob.roll);
    if (!sinking && r > 0.5 && dt > 0) {
      const power = 0.07 + 0.05 * r;
      if (this.bobDir.y > 0 && dy < 0) this.rockSplash(ship, power, 0);
      // A positive roll turns her clockwise, so the right side is down at the top of a swing.
      else if (this.bobDir.roll > 0 && droll < 0 && next.roll > 0.15) this.rockSplash(ship, power * 0.8, 1);
      else if (this.bobDir.roll < 0 && droll > 0 && next.roll < -0.15) this.rockSplash(ship, power * 0.8, -1);
    }
    if (dy) this.bobDir.y = dy;
    if (droll) this.bobDir.roll = droll;
    this.bob = next;
    // Applied at the end of the frame (see frame), after everything that reads the layout.
    this.bobPending = ship;
  }

  private applyBob(ship: HTMLElement): void {
    ship.style.translate = `${this.bob.x.toFixed(2)}px ${this.bob.y.toFixed(2)}px`;
    ship.style.rotate = `${this.bob.roll.toFixed(3)}deg`;
    this.appliedBob = { ...this.bob };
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
    const ctx = this.canvas.getContext('2d');
    if (!ctx) return;

    // The painted scene is 1376 x 768. Fill the window, keeping the sea along the bottom edge.
    const scale = Math.max(cssW / 1376, cssH / 768);
    const offX = (cssW - 1376 * scale) / 2;
    const offY = cssH - 768 * scale;
    this.parallax.setExtents(-offX / scale - 40, -offY / scale - 40, (cssW - offX) / scale + 40);
    const tr = this.parallax.stepAndComputeTransform(t, dt);

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#040814';
    ctx.fillRect(0, 0, w, h);
    ctx.setTransform(dpr * scale, 0, 0, dpr * scale, dpr * offX, dpr * offY);
    ctx.imageSmoothingEnabled = false;
    this.parallax.drawBackgroundAndBehindShipOcean(ctx, t, tr);
    // Lightning in the far sky, behind the nearer sea, as on the title.
    const storm = this.lightningAt(t);
    this.drawLightningBolt(ctx, storm, { x: -offX / scale, y: -offY / scale, w: cssW / scale, h: cssH / scale });
    this.parallax.drawHullContactAndForegroundWaves(ctx, t, tr, false);
    this.drawRain(ctx, t, cssW, cssH, dpr);
    // The strike lights up the whole sea and sky for a moment.
    if (storm.flash > 0.01) {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = `rgba(170, 205, 255, ${storm.flash * 0.2})`;
      ctx.fillRect(0, 0, w, h);
      ctx.globalCompositeOperation = 'source-over';
    }

    // The ship rides the swell; after a breach the sea's waves are laid over the rooms, from the bottom up,
    // and white water splashes up at her corners.
    this.bobShip(t, dt);
    this.stepFlood(dt);
    const game = this.flood.parentElement;
    const flooding = this.floodLevel > 0.002;
    const splashing = this.splashes.active || this.splashAt !== null;
    if (game && (flooding || splashing)) {
      const fctx = this.prepFlood();
      if (fctx) {
        // The top of the sea: the horizon line the backdrop draws (see drawBackgroundAndBehindShipOcean).
        if (flooding) this.drawFlood(fctx, game, t, tr, (426 + tr.pyBase * 0.34 + 8) * scale + offY, scale, offX, offY, dpr);
        this.drawSplash(fctx, game, dt, dpr);
      }
    } else if (this.flood.isConnected && this.flood.width) {
      this.flood.getContext('2d')?.clearRect(0, 0, this.flood.width, this.flood.height);
    }
    // Move the ship last, after anything above that reads the layout, so a read never follows a
    // style change in the same frame.
    if (this.bobPending) {
      this.applyBob(this.bobPending);
      this.bobPending = null;
    }
  }
}
