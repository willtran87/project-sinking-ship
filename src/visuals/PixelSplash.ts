/**
 * White water as pixel art: splashes thrown up where a hull slaps the sea, used by the voyage screen
 * (a breach, the ship rocking) and the title (the ship heaving on the swell).
 *
 * Drops are flung up and out and pulled back down, stretched into streaks while they rise fast,
 * shrinking and turning bluer as they fall; big ones are shaded (a white glint on top, deeper blue
 * beneath) and some glint on and off. A drop falling back into the sea leaves a little ripple. Foam
 * spreads along the waterline as short dashes, and faint mist hangs and drifts up. Everything sits on a
 * grid of 4 screen pixels.
 *
 * It works in whatever coordinates the canvas is drawn in: set `unit` to how many of those units make
 * one screen pixel (1 when drawing in screen pixels), and positions, sizes and speeds follow.
 */

/** One droplet of a splash: where it is, how it moves, when it goes (in the splash's units). */
interface Drop {
  x: number;
  y: number;
  /** The waterline it came from: a falling drop is gone once it is back below it. */
  y0: number;
  vx: number;
  vy: number;
  age: number;
  life: number;
  /** Seconds before it is thrown. */
  delay: number;
  size: number;
  /** How far along the colours it starts (white, then paler and deeper blues as it falls). */
  tint: number;
  /**
   * What it is: a drop of the plume or the spray (flies and falls back), foam (spreads along the
   * waterline as short dashes), mist (hangs and drifts up, faint) or a ripple (where a drop fell back).
   */
  kind: 'drop' | 'foam' | 'mist' | 'ripple';
  /** Glints on and off as it flies. */
  twinkle: boolean;
}

/** The grid, in screen pixels: every droplet is a square a whole number of these across, snapped to it. */
const GRID = 4;
const COLORS = ['#ffffff', '#e0f2fe', '#bae6fd', '#7dd3fc', '#38bdf8'];
/** The shaded underside of a big drop. */
const SHADE = '#2563eb';
/** Most droplets alive at once, so ripples cannot pile up without end. */
const MAX_DROPS = 2400;

export class PixelSplash {
  /** How many of the canvas's units make one screen pixel. */
  public unit = 1;
  private drops: Drop[] = [];

  /** Whether anything is still in the air (or waiting to be thrown). */
  get active(): boolean {
    return this.drops.length > 0;
  }

  /**
   * A splash at (x, y), thrown outwards (`dir` -1 to the left, 1 to the right). `power` 1 is a full
   * splash (a breach); a small fraction is the slap of a hull rocking in the swell (fewer droplets,
   * thrown lower and less far).
   */
  spawn(x: number, y: number, dir: number, power = 1): void {
    const u = this.unit;
    const P = GRID * u;
    const rnd = (a: number, b: number) => a + Math.random() * (b - a);
    const add = (d: Omit<Drop, 'age' | 'y0' | 'twinkle'>) =>
      this.drops.push({ ...d, age: 0, y0: y, twinkle: d.kind === 'drop' && Math.random() < 0.2 });
    const n = (count: number) => Math.max(2, Math.round(count * power));
    const v = (0.35 + 0.65 * power) * u;
    const big = power < 0.5 ? 0.15 : 0.4;
    // The plume: a thick column of water heaved up, leaning out from the hull.
    for (let i = 0; i < n(170); i++) {
      add({ x: x + rnd(-16, 16) * u, y: y + rnd(-6, 6) * u, vx: dir * rnd(-20, 150) * v, vy: -rnd(240, 560) * v, life: rnd(0.8, 1.4) * (v / u), size: Math.random() < big ? P * 2 : P, delay: rnd(0, 0.24), tint: rnd(0, 1.2), kind: 'drop' });
    }
    // Spray: fewer, faster drops flung highest and furthest.
    for (let i = 0; i < n(50); i++) {
      add({ x: x + rnd(-10, 10) * u, y, vx: dir * rnd(70, 250) * v, vy: -rnd(480, 700) * v, life: rnd(0.7, 1.05) * (v / u), size: P, delay: rnd(0.04, 0.2), tint: rnd(0, 0.6), kind: 'drop' });
    }
    // Foam: white water spreading along the waterline and settling.
    for (let i = 0; i < n(64); i++) {
      add({ x: x + rnd(-20, 20) * u, y: y + rnd(-4, 4) * u, vx: dir * rnd(-50, 190) * v, vy: -rnd(10, 90) * u, life: rnd(1.0, 1.9), size: Math.random() < big ? P * 2 : P, delay: rnd(0.05, 0.45), tint: rnd(0, 0.8), kind: 'foam' });
    }
    // Mist: faint, slow and lingering, over the plume.
    for (let i = 0; i < n(22); i++) {
      add({ x: x + (rnd(-24, 24) + dir * rnd(0, 30)) * u, y: y - rnd(10, 70) * v, vx: dir * rnd(-10, 50) * u, vy: -rnd(20, 70) * u, life: rnd(1.2, 2.2), size: P * 2, delay: rnd(0.1, 0.4), tint: 0, kind: 'mist' });
    }
  }

  /** Move every droplet on by `dt` seconds and draw it, in the canvas's current coordinates. */
  step(ctx: CanvasRenderingContext2D, dt: number): void {
    if (!this.drops.length) return;
    const u = this.unit;
    const P = GRID * u;
    const snap = (val: number) => Math.round(val / P) * P;
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    const drops = this.drops;
    const initialLen = drops.length;
    let write = 0;
    let ripplesAdded = 0;
    for (let i = 0; i < initialLen; i++) {
      const d = drops[i];
      if (d.delay > 0) {
        d.delay -= dt;
        drops[write++] = d;
        continue;
      }
      d.age += dt;
      const gravity = (d.kind === 'drop' ? 1150 : d.kind === 'foam' ? 260 : d.kind === 'mist' ? -40 : 0) * u;
      const drag = d.kind === 'drop' ? 0.4 : d.kind === 'ripple' ? 3 : 1.6;
      d.vy += gravity * dt;
      d.vx *= Math.max(0, 1 - drag * dt);
      d.x += d.vx * dt;
      d.y += d.vy * dt;
      if (d.kind === 'foam' && d.y > d.y0) {
        d.y = d.y0;
        d.vy = 0;
      }
      if (d.age >= d.life) continue;
      // A drop falling back into the sea is gone, and leaves a little ripple spreading both ways.
      if (d.kind === 'drop' && d.vy > 0 && d.y > d.y0 + P) {
        if (Math.random() < 0.5 && initialLen + ripplesAdded < MAX_DROPS) {
          for (const side of [-1, 1]) {
            drops.push({ x: d.x, y: d.y0, y0: d.y0, vx: side * (30 + Math.random() * 40) * u, vy: 0, age: 0, life: 0.35 + Math.random() * 0.2, delay: 0, size: P * 2, tint: 0, kind: 'ripple', twinkle: false });
            ripplesAdded++;
          }
        }
        continue;
      }
      drops[write++] = d;
      const k = d.age / d.life;
      const fade = k < 0.65 ? 1 : 1 - (k - 0.65) / 0.35;
      const x = snap(d.x);
      const y = snap(d.y);
      const color = COLORS[Math.min(COLORS.length - 1, Math.floor(k * 3.2 + d.tint))];
      if (d.kind === 'mist') {
        ctx.globalAlpha = 0.22 * fade;
        ctx.fillStyle = '#dbeafe';
        ctx.fillRect(x, y, d.size, d.size);
      } else if (d.kind === 'ripple') {
        ctx.globalAlpha = 0.85 * (1 - k);
        ctx.fillStyle = '#f0f9ff';
        ctx.fillRect(x, y, d.size, P);
      } else if (d.kind === 'foam') {
        ctx.globalAlpha = fade;
        ctx.fillStyle = color;
        ctx.fillRect(x, y, d.size * 2, P);
      } else {
        ctx.globalAlpha = fade;
        const size = k < 0.55 ? d.size : Math.max(P, d.size - P);
        // Rising fast, a drop is a short streak trailing below it.
        const tall = d.vy < -320 * u ? size + P : size;
        const glint = d.twinkle && Math.floor(d.age * 12) % 2 === 0;
        ctx.fillStyle = glint ? '#ffffff' : color;
        ctx.fillRect(x, y, size, tall);
        if (size >= P * 2) {
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(x, y, P, P);
          ctx.globalAlpha = fade * 0.75;
          ctx.fillStyle = SHADE;
          ctx.fillRect(x + size - P, y + tall - P, P, P);
        }
      }
    }
    // Compact any newly appended ripples down into the write slot in place (zero per-frame array GC).
    for (let i = initialLen; i < drops.length; i++) {
      drops[write++] = drops[i];
    }
    drops.length = write;
    ctx.restore();
  }
}
