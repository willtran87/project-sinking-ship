import type { TitleParallaxTransform } from './TitleParallaxBackdrop';

/**
 * The title ship art has four jets of water painted onto the hull, pouring out of a window or a
 * porthole each. Painted, they stand still. This repaints each jet as a short looping animation:
 * streaks of light and dark water run from the mouth down to the sea, speeding up as they fall,
 * while droplets fly off the sides and foam hops where the jet lands.
 *
 * All coordinates are in the pixels of `title_ship_layer.png` (1376 x 768).
 */
interface PourJet {
  /** Where the water leaves the hull. */
  mouth: [number, number];
  /** Where it meets the sea. */
  base: [number, number];
  /** Half the jet's width at the mouth and at the base. */
  halfMouth: number;
  halfBase: number;
}

const JETS: PourJet[] = [
  { mouth: [429, 578], base: [404, 630], halfMouth: 8, halfBase: 20 },
  { mouth: [523, 570], base: [492, 642], halfMouth: 9, halfBase: 22 },
  { mouth: [651, 633], base: [631, 680], halfMouth: 7, halfBase: 16 },
  { mouth: [767, 627], base: [736, 696], halfMouth: 8, halfBase: 20 },
];

const FRAMES = 16;
const LOOP_SECONDS = 0.56;
/** Length of the repeating streak pattern, and of one streak cell in it. */
const PATTERN = 36;
const CELL = 6;

interface BuiltJet {
  jet: PourJet;
  x: number;
  y: number;
  len: number;
  ux: number;
  uy: number;
  frames: HTMLCanvasElement[];
}

function hash01(n: number): number {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

function isWater(r: number, g: number, b: number, a: number): boolean {
  if (a < 200) return false;
  // Teal and light-blue body of the jet, or its near-white foam.
  return (b > 105 && g > r + 16) || (r > 180 && g > 205 && b > 220);
}

export class HullPourEffect {
  private built: BuiltJet[] = [];

  /** Cut the jets out of the loaded ship art and paint their animation frames. */
  public build(shipImg: HTMLImageElement): void {
    this.built = [];
    const imgW = shipImg.naturalWidth;
    const imgH = shipImg.naturalHeight;
    if (!imgW || !imgH) return;

    JETS.forEach((jet, j) => {
      const [mx, my] = jet.mouth;
      const [bx, by] = jet.base;
      const len = Math.hypot(bx - mx, by - my);
      const ux = (bx - mx) / len;
      const uy = (by - my) / len;
      const pad = jet.halfBase + 6;
      const x0 = Math.max(0, Math.floor(Math.min(mx, bx) - pad));
      const y0 = Math.max(0, Math.floor(Math.min(my, by) - pad));
      const x1 = Math.min(imgW, Math.ceil(Math.max(mx, bx) + pad));
      const y1 = Math.min(imgH, Math.ceil(Math.max(my, by) + pad));
      const w = x1 - x0;
      const h = y1 - y0;
      if (w <= 0 || h <= 0) return;

      const src = document.createElement('canvas');
      src.width = w;
      src.height = h;
      const sg = src.getContext('2d', { willReadFrequently: true })!;
      sg.drawImage(shipImg, x0, y0, w, h, 0, 0, w, h);
      const d = sg.getImageData(0, 0, w, h).data;

      // How strongly each pixel takes part: 1 down the jet, fading out into the foam at its foot.
      const weight = new Float32Array(w * h);
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const i = y * w + x;
          if (!isWater(d[i * 4], d[i * 4 + 1], d[i * 4 + 2], d[i * 4 + 3])) continue;
          const px = x + x0 - mx;
          const py = y + y0 - my;
          const s = px * ux + py * uy;
          const c = -px * uy + py * ux;
          if (s < -5 || s > len * 1.12) continue;
          const u = Math.max(0, Math.min(1, s / len));
          if (Math.abs(c) > jet.halfMouth + (jet.halfBase - jet.halfMouth) * u) continue;
          weight[i] = s < len * 0.7 ? 1 : Math.max(0, 1 - (s - len * 0.7) / (len * 0.42));
        }
      }

      const frames: HTMLCanvasElement[] = [];
      for (let f = 0; f < FRAMES; f++) {
        const fc = document.createElement('canvas');
        fc.width = w;
        fc.height = h;
        const fg = fc.getContext('2d')!;
        const out = fg.createImageData(w, h);
        const o = out.data;
        for (let y = 0; y < h; y++) {
          for (let x = 0; x < w; x++) {
            const i = y * w + x;
            const wt = weight[i];
            if (wt <= 0) continue;
            let r = d[i * 4];
            let g = d[i * 4 + 1];
            let b = d[i * 4 + 2];

            // Pixels inside the jet lose some of their painted texture so the moving streaks read
            // clearly; the outline keeps the painted colours.
            const inside =
              x > 0 && y > 0 && x < w - 1 && y < h - 1 &&
              weight[i - 1] > 0 && weight[i + 1] > 0 && weight[i - w] > 0 && weight[i + w] > 0;
            if (inside) {
              const flat = 0.4 * wt;
              r += (78 - r) * flat;
              g += (164 - g) * flat;
              b += (214 - b) * flat;
            }

            // Work on a 2-pixel grid to match the chunky pixels of the art.
            const px = ((x + x0) & ~1) - mx;
            const py = ((y + y0) & ~1) - my;
            const s = px * ux + py * uy;
            const c = -px * uy + py * ux;
            const lane = Math.floor((c + 64) / 3);
            // Falling water speeds up, so streaks stretch and move faster lower down.
            const fall = Math.pow(Math.max(0, s) + 2, 0.82) * 1.9;
            const speed = hash01(lane * 7.3 + j * 31.1) < 0.35 ? 2 : 1;
            const v = fall - (speed * PATTERN * f) / FRAMES + hash01(lane * 3.1 + j * 5.7) * PATTERN;
            const cell = Math.floor((((v % PATTERN) + PATTERN) % PATTERN) / CELL);
            const pick = hash01(lane * 17.7 + cell * 5.3 + j * 101.3);
            if (pick < 0.3) {
              const k = 0.82 * wt;
              r += (236 - r) * k;
              g += (250 - g) * k;
              b += (255 - b) * k;
            } else if (pick < 0.54) {
              const k = 0.5 * wt;
              r += (16 - r) * k;
              g += (88 - g) * k;
              b += (146 - b) * k;
            }
            o[i * 4] = r;
            o[i * 4 + 1] = g;
            o[i * 4 + 2] = b;
            o[i * 4 + 3] = 255;
          }
        }
        fg.putImageData(out, 0, 0);
        frames.push(fc);
      }
      this.built.push({ jet, x: x0, y: y0, len, ux, uy, frames });
    });
  }

  /** Draw over the ship art, moving and rolling with it. */
  public draw(ctx: CanvasRenderingContext2D, t: number, tr: TitleParallaxTransform): void {
    if (!this.built.length) return;
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.translate(tr.shipOffsetX, tr.shipOffsetY);
    ctx.translate(720, 620);
    ctx.rotate(tr.shipRollRad);
    ctx.translate(-720, -620);

    const frame = Math.floor((t / LOOP_SECONDS) * FRAMES);
    this.built.forEach((bj, j) => {
      ctx.drawImage(bj.frames[(((frame + j * 5) % FRAMES) + FRAMES) % FRAMES], bj.x, bj.y);
      this.drawSpray(ctx, t, bj, j);
    });
    ctx.restore();
  }

  private drawSpray(ctx: CanvasRenderingContext2D, t: number, bj: BuiltJet, j: number): void {
    const { jet, len, ux, uy } = bj;
    const nx = -uy;
    const ny = ux;
    const dot = (x: number, y: number, size: number, alpha: number): void => {
      ctx.fillStyle = `rgba(232, 248, 255, ${alpha})`;
      ctx.fillRect(Math.round(x / 2) * 2, Math.round(y / 2) * 2, size, size);
    };

    // Droplets thrown off the sides of the jet, then pulled down.
    for (let i = 0; i < 7; i++) {
      const seed = j * 13.7 + i * 3.1;
      const life = (t * (1.25 + (i % 3) * 0.3) + hash01(seed) * 7) % 1;
      const s0 = len * (0.12 + 0.6 * hash01(seed + 1.9));
      const side = i % 2 ? 1 : -1;
      const half = jet.halfMouth + (jet.halfBase - jet.halfMouth) * (s0 / len);
      const sx = jet.mouth[0] + ux * s0 + nx * side * half * 0.7;
      const sy = jet.mouth[1] + uy * s0 + ny * side * half * 0.7;
      const vx = nx * side * 26 + ux * 30 - 8;
      const vy = ny * side * 26 + uy * 30 - 16;
      const tt = life * 0.6;
      dot(sx + vx * tt, sy + vy * tt + 110 * tt * tt, i % 4 === 0 ? 4 : 2, (1 - life) * 0.9);
    }

    // Foam hopping where the jet lands.
    for (let i = 0; i < 6; i++) {
      const seed = j * 29.3 + i * 7.7;
      const life = (t * (1.5 + (i % 2) * 0.45) + hash01(seed) * 5) % 1;
      const spread = (hash01(seed + 2.3) - 0.5) * jet.halfBase * 2.1;
      const fx = jet.base[0] + nx * spread + (hash01(seed + 4.1) - 0.5) * 10 * life;
      const fy = jet.base[1] + ny * spread - 2 - Math.sin(life * Math.PI) * (6 + hash01(seed + 6.2) * 11);
      dot(fx, fy, i % 3 === 0 ? 4 : 2, (1 - life) * 0.85);
    }
  }
}
