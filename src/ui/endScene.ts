import type { ManagerId } from '../core/rules';
import { TitleParallaxBackdrop } from '../visuals/TitleParallaxBackdrop';

/**
 * The living scene behind the career result, on the same sea and sky as the title.
 *  - Lost: the ship, with nobody left aboard, is already standing on her stern, bow high, and
 *    keeps sliding under.
 *  - Won: the player flies off in the helicopter, sitting in the open door with a fan of
 *    banknotes, more trailing behind, while the ship goes down bow-up on the horizon.
 */
export class EndScene {
  private canvas = document.createElement('canvas');
  private parallax = new TitleParallaxBackdrop();
  private ship = new Image();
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

  constructor() {
    this.canvas.className = 'end-scene';
    this.canvas.setAttribute('aria-hidden', 'true');
    this.parallax.showFlare = false;
    // A version of the ship with her whole hull drawn and no painted sea stuck to it, so she can be
    // lifted and tilted clear of the water.
    this.ship.src = 'assets/world/end_ship.png';
  }

  start(won: boolean, me: ManagerId): void {
    if (this.running && this.won === won && this.me === me) return;
    this.won = won;
    this.me = me;
    this.seat = { a: new Image(), b: new Image() };
    if (won) {
      this.heli.src = 'assets/sprites/heli_empty.png';
      for (const k of ['a', 'b'] as const) this.seat[k].src = `assets/sprites/${me}_seat_${k}.png`;
    }
    if (!this.canvas.isConnected) document.body.prepend(this.canvas);
    this.canvas.style.display = '';
    this.started = performance.now();
    this.last = this.started;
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

  private noise(n: number): number {
    const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
    return x - Math.floor(x);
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
    const ctx = this.canvas.getContext('2d');
    if (!ctx) return;

    // The painted scene is 1376 x 768. Fill the window; keep the sea along the bottom edge.
    const scale = Math.max(cssW / 1376, cssH / 768);
    const offX = (cssW - 1376 * scale) / 2;
    const offY = cssH - 768 * scale;
    const view = { x: -offX / scale, y: -offY / scale, w: cssW / scale, h: cssH / scale };
    this.parallax.setExtents(view.x - 40, view.y - 40, view.x + view.w + 40);
    const tr = this.parallax.stepAndComputeTransform(t, dt);
    const flash = this.lightning(t);

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#040814';
    ctx.fillRect(0, 0, w, h);
    ctx.setTransform(dpr * scale, 0, 0, dpr * scale, dpr * offX, dpr * offY);
    ctx.imageSmoothingEnabled = false;

    this.parallax.drawBackgroundAndBehindShipOcean(ctx, t, tr);
    this.drawBolt(ctx, flash, view);
    if (this.won) this.drawDistantShip(ctx, t);
    else this.drawSinkingShip(ctx, t);
    this.parallax.drawHullContactAndForegroundWaves(ctx, t, tr, false);
    if (this.won) this.drawEscape(ctx, t, dpr * scale);
    else this.drawFoam(ctx, t);
    this.drawRain(ctx, t, view);
    if (flash.level > 0.01) {
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = `rgba(170, 205, 255, ${flash.level * (this.won ? 0.12 : 0.22)})`;
      ctx.fillRect(view.x, view.y, view.w, view.h);
      ctx.globalCompositeOperation = 'source-over';
    }

    // Darken the corners a little.
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    const shade = ctx.createRadialGradient(w / 2, h * 0.42, h * 0.4, w / 2, h * 0.42, Math.hypot(w, h) * 0.62);
    shade.addColorStop(0, 'rgba(2, 4, 12, 0)');
    shade.addColorStop(1, 'rgba(2, 4, 12, 0.55)');
    ctx.fillStyle = shade;
    ctx.fillRect(0, 0, w, h);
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
    ctx.drawImage(this.ship, 0, 0, 1376, 768);

    // Sirens still turning.
    for (const [sx, sy, phase] of [
      [465, 405, 2.1],
      [722, 268, 4.2],
    ]) {
      const pulse = Math.max(0, Math.sin(t * 6.4 + phase));
      if (pulse < 0.2) continue;
      const g = ctx.createRadialGradient(sx, sy, 2, sx, sy, 34);
      g.addColorStop(0, `rgba(254, 120, 120, ${pulse * 0.75})`);
      g.addColorStop(1, 'rgba(248, 70, 70, 0)');
      ctx.fillStyle = g;
      ctx.fillRect(sx - 34, sy - 34, 68, 68);
    }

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

  /** Won: the ship far behind, standing almost on end and slipping under at the horizon. */
  private drawDistantShip(ctx: CanvasRenderingContext2D, t: number): void {
    if (!this.ready(this.ship)) return;
    const p = this.sinkProgress(t, 44);
    const waterline = 500;
    ctx.save();
    ctx.beginPath();
    ctx.rect(-4000, -4000, 8000, 4000 + waterline);
    ctx.clip();
    // Well down by the stern from the start: about a third of her is already under.
    ctx.translate(250, waterline + 150 + 110 * p + Math.sin(t * 1.2) * 2);
    ctx.rotate(-(0.72 + 0.3 * p) + Math.sin(t * 0.7) * 0.01);
    ctx.scale(0.42, 0.42);
    ctx.translate(-330, -690);
    ctx.drawImage(this.ship, 0, 0, 1376, 768);
    for (const [sx, sy, phase] of [
      [465, 405, 2.1],
      [722, 268, 4.2],
    ]) {
      const pulse = Math.max(0, Math.sin(t * 6.4 + phase));
      if (pulse < 0.25) continue;
      const g = ctx.createRadialGradient(sx, sy, 2, sx, sy, 46);
      g.addColorStop(0, `rgba(254, 120, 120, ${pulse * 0.8})`);
      g.addColorStop(1, 'rgba(248, 70, 70, 0)');
      ctx.fillStyle = g;
      ctx.fillRect(sx - 46, sy - 46, 92, 92);
    }
    ctx.restore();
    // Surf and spray where she cuts the water.
    for (let i = 0; i < 30; i++) {
      const fx = 170 + i * 9 + Math.sin(t * 1.7 + i) * 3;
      if (Math.sin(i * 2.3 + t * 2.1) < -0.3) continue;
      ctx.fillStyle = 'rgba(224, 242, 254, 0.85)';
      ctx.fillRect(Math.round(fx), waterline - 3 + Math.round(Math.sin(t * 2 + i * 0.7) * 1.5), 7, 3);
      const life = (t * 0.9 + this.noise(i)) % 1;
      ctx.fillStyle = `rgba(224, 242, 254, ${(1 - life) * 0.7})`;
      ctx.fillRect(Math.round(fx), waterline - 6 - Math.round(life * 26), 2, 2);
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
    // Tail rotor, face-on: a faint disc with three slim blades.
    const tailX = left + dw * 0.955;
    const tailY = top + dh * 0.43;
    const tailR = 40;
    ctx.fillStyle = 'rgba(203, 213, 225, 0.16)';
    ctx.beginPath();
    ctx.arc(tailX, tailY, tailR, 0, Math.PI * 2);
    ctx.fill();
    ctx.save();
    ctx.translate(tailX, tailY);
    ctx.rotate(t * 17);
    ctx.fillStyle = 'rgba(226, 232, 240, 0.5)';
    for (let b = 0; b < 3; b++) {
      ctx.rotate((Math.PI * 2) / 3);
      ctx.fillRect(3, -2, tailR - 4, 4);
    }
    ctx.restore();
    // Navigation lights.
    ctx.fillStyle = Math.floor(t * 5) % 2 === 0 ? '#ef4444' : '#4ade80';
    ctx.fillRect(left + 36, top + dh - 54, 7, 7);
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
