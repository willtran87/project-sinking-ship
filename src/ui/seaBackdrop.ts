import { TitleParallaxBackdrop } from '../visuals/TitleParallaxBackdrop';

/**
 * The night sea and sky from the title screen, drawn full-window behind the voyage screen:
 * moon, aurora, clouds, icebergs and rolling waves. No ship; the voyage screen draws its own.
 */
export class SeaBackdrop {
  private canvas = document.createElement('canvas');
  private parallax = new TitleParallaxBackdrop();
  private raf = 0;
  private running = false;
  private started = performance.now();
  private last = performance.now();

  constructor() {
    this.parallax.showRescueShip = false;
    this.canvas.className = 'sea-backdrop';
    this.canvas.setAttribute('aria-hidden', 'true');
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
  }
}
