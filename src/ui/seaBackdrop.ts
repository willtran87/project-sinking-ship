import { TitleParallaxBackdrop, type TitleParallaxTransform } from '../visuals/TitleParallaxBackdrop';

/**
 * The night sea and sky from the title screen, drawn full-window behind the voyage screen:
 * moon, aurora, clouds, icebergs and rolling waves. No ship; the voyage screen draws its own.
 * After a breach the sea's waves are also laid over the ship's rooms: see setFlood.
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
  /** A breach waits for its card to land: the level to apply, and when. */
  private floodPending: { level: number; at: number } | null = null;
  /** The rooms' box on screen. Frozen while the ship goes down, so the line does not follow her under. */
  private roomsBox: DOMRect | null = null;

  constructor() {
    this.parallax.showFlare = false;
    this.canvas.className = 'sea-backdrop';
    this.canvas.setAttribute('aria-hidden', 'true');
    this.flood.className = 'flood-sea';
    this.flood.setAttribute('aria-hidden', 'true');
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
    if (this.flood.parentElement !== game) game.prepend(this.flood);
    this.floodFirst = firstLevel;
    if (level < this.floodTarget) {
      this.floodTarget = this.floodLevel = level;
      this.floodVel = 0;
      this.floodPending = null;
    } else if (level > this.floodTarget && !(this.floodPending && this.floodPending.level === level)) {
      this.floodPending = { level, at: performance.now() + delayMs };
    }
  }

  /** Move the line towards its level like a spring, so a breach washes up a little past it and settles. */
  private stepFlood(dt: number): void {
    if (this.floodPending && performance.now() >= this.floodPending.at) {
      this.floodTarget = this.floodPending.level;
      this.floodVel += 0.6;
      this.floodPending = null;
    }
    this.floodVel += ((this.floodTarget - this.floodLevel) * 14 - this.floodVel * 4.2) * dt;
    this.floodLevel += this.floodVel * dt;
  }

  /**
   * Draw one of the sea's wave layers (the lower mid-ocean swell) on the flood canvas exactly where the
   * backdrop draws it, and keep only what lies below the line. `horizonY` is the top of the sea on screen; the rest places the scene.
   */
  private drawFlood(t: number, tr: TitleParallaxTransform, horizonY: number, scale: number, offX: number, offY: number, dpr: number): void {
    const c = this.flood;
    const game = c.parentElement;
    if (!game) return;
    const cssW = window.innerWidth;
    const cssH = window.innerHeight;
    // The canvas is fixed to the window, except while the screen shakes: a transformed parent becomes
    // its frame, so place it back over the window from there (and the sea shakes with everything else).
    if (getComputedStyle(game).transform !== 'none') {
      const frame = (game.offsetParent as HTMLElement | null)?.getBoundingClientRect();
      c.style.left = `${-((frame?.left ?? 0) + game.offsetLeft)}px`;
      c.style.top = `${-((frame?.top ?? 0) + game.offsetTop)}px`;
    } else if (c.style.left) {
      c.style.left = '';
      c.style.top = '';
    }
    if (c.width !== this.canvas.width || c.height !== this.canvas.height) {
      c.width = this.canvas.width;
      c.height = this.canvas.height;
    }
    const ctx = c.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalCompositeOperation = 'source-over';
    ctx.clearRect(0, 0, c.width, c.height);

    const rooms = game.querySelector<HTMLElement>('.rooms');
    if (rooms && !game.querySelector('.ship.sinking')) this.roomsBox = rooms.getBoundingClientRect();
    const box = this.roomsBox;
    if (!box) return;
    // The line, on screen: from the bottom of the window up the rooms by the level (reached at the
    // first breach's level), and never above the sea's own horizon.
    const level = Math.max(0, this.floodLevel);
    const roomsY = box.bottom - level * box.height;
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
    // Keep only what lies below the line, with a soft edge so the sea fades in rather than being cut.
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const feather = Math.max(18, box.height * 0.08);
    const g = ctx.createLinearGradient(0, lineY - feather, 0, lineY + feather);
    g.addColorStop(0, 'rgba(0, 0, 0, 0)');
    g.addColorStop(1, 'rgba(0, 0, 0, 1)');
    ctx.globalCompositeOperation = 'destination-in';
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, cssW, cssH);
    ctx.globalCompositeOperation = 'source-over';

    // Keep the room names and status tags clear of the sea: they carry the game's information.
    // Not once she is sinking: they fade away then, and gaps in the water would show where they were.
    if (game.querySelector('.ship.sinking')) return;
    const at = c.getBoundingClientRect();
    for (const label of game.querySelectorAll<HTMLElement>('.room .rname, .room .rtag')) {
      const r = label.getBoundingClientRect();
      if (r.bottom < lineY - feather) continue;
      ctx.clearRect(r.left - at.left - 2, r.top - at.top - 2, r.width + 4, r.height + 4);
    }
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
    this.parallax.drawHullContactAndForegroundWaves(ctx, t, tr, false);

    // After a breach the sea's waves are laid over the rooms, from the bottom up.
    this.stepFlood(dt);
    if (this.flood.isConnected && this.floodLevel > 0.002) {
      // The top of the sea: the horizon line the backdrop draws (see drawBackgroundAndBehindShipOcean).
      this.drawFlood(t, tr, (426 + tr.pyBase * 0.34 + 8) * scale + offY, scale, offX, offY, dpr);
    } else if (this.flood.isConnected && this.flood.width) {
      this.flood.getContext('2d')?.clearRect(0, 0, this.flood.width, this.flood.height);
    }
  }
}
