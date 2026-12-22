import type { TitleParallaxTransform } from './TitleParallaxBackdrop';

/**
 * Decoupled pixel-art waterfall jets pouring out of four breached windows and brass portholes
 * along the listing hull on a clean 2x2 pixel grid (`1376 x 768` ship coordinates):
 *  - Two upper cascades spilling over the flooded lower-promenade window sills (`424, 583` & `524, 575`)
 *  - Two lower cascades gushing out of breached brass portholes (`649, 635` & `766, 629`)
 *
 * Pre-baked into 16 lightweight offscreen sprite frames at startup so per-frame rendering costs
 * just 4 tiny `drawImage` blits plus crisp pixel spray droplets—leaving `title_ship_hull.webp` 100% splash-free.
 */
interface PourJet {
  /** Where the water spills out of the window sill or porthole rim. */
  mouth: [number, number];
  /** Where the falling cascade meets the foreground sea. */
  base: [number, number];
  /** Half-width at the sill/porthole mouth and where it flares at the sea. */
  halfMouth: number;
  halfBase: number;
}

const JETS: PourJet[] = [
  { mouth: [424, 583], base: [398, 638], halfMouth: 6.5, halfBase: 16 },
  { mouth: [524, 575], base: [493, 650], halfMouth: 7.5, halfBase: 18 },
  { mouth: [649, 635], base: [629, 686], halfMouth: 6.0, halfBase: 14 },
  { mouth: [766, 629], base: [737, 700], halfMouth: 6.5, halfBase: 16 },
];

const FRAMES = 16;
const LOOP_SECONDS = 0.54;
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

export class HullPourEffect {
  private built: BuiltJet[] = [];

  /** Pre-bake 16 looping 2x2 pixel-art frames for each of the 4 decoupled hull pour cascades (idempotent). */
  public ensureBuilt(): void {
    if (this.built.length > 0) return;
    this.build();
  }

  /** Release all pre-baked offscreen frames. */
  public dispose(): void {
    for (const bj of this.built) {
      for (const f of bj.frames) {
        f.width = 0;
        f.height = 0;
      }
    }
    this.built = [];
  }

  /** Pre-bake 16 looping 2x2 pixel-art frames for each of the 4 decoupled hull pour cascades. */
  public build(): void {
    this.dispose();

    JETS.forEach((jet, j) => {
      const [mx, my] = jet.mouth;
      const [bx, by] = jet.base;
      const dxTotal = bx - mx;
      const dyTotal = by - my;
      const len = Math.hypot(dxTotal, dyTotal);
      const ux = dxTotal / len;
      const uy = dyTotal / len;

      const pad = Math.ceil(jet.halfBase + 10);
      const x0 = Math.floor(Math.min(mx, bx) - pad) & ~1;
      const y0 = Math.floor(Math.min(my, by) - 6) & ~1;
      const x1 = (Math.ceil(Math.max(mx, bx) + pad) + 1) & ~1;
      const y1 = (Math.ceil(Math.max(my, by) + 10) + 1) & ~1;
      const w = x1 - x0;
      const h = y1 - y0;

      const frames: HTMLCanvasElement[] = [];
      for (let f = 0; f < FRAMES; f++) {
        const fc = document.createElement('canvas');
        fc.width = w;
        fc.height = h;
        const fg = fc.getContext('2d')!;
        const out = fg.createImageData(w, h);
        const o = out.data;

        // Step in 2x2 pixel blocks so every water streak matches the ship's native pixel grid
        for (let byPx = 0; byPx < h; byPx += 2) {
          const wy = y0 + byPx;
          if (wy < my - 2 || wy > by + 6) continue;
          const u = (wy - my) / Math.max(1, dyTotal);
          if (u < -0.04 || u > 1.08) continue;
          const uc = Math.max(0, Math.min(1, u));

          // Natural ballistic waterfall curve: shoots outward from the hull lip, then steepens downward under gravity
          const spineX = mx + dxTotal * (1.28 * uc - 0.28 * uc * uc);
          const halfW = jet.halfMouth + (jet.halfBase - jet.halfMouth) * Math.pow(uc, 0.85);

          for (let bxPx = 0; bxPx < w; bxPx += 2) {
            const wx = x0 + bxPx;
            const offX = wx - spineX;

            // Subtle animated 2px edge flutter along the falling stream
            const edgeWave =
              (hash01(Math.floor(uc * 14 - (f / FRAMES) * 4) * 19.3 + j * 41.7 + (offX > 0 ? 7 : 0)) - 0.5) *
              (2.4 * uc);
            const effHalf = halfW + edgeWave;
            if (Math.abs(offX) > effHalf) continue;

            // Taper alpha cleanly at the bottom into the live sea swells (no frozen splash skirt)
            const fadeFoot =
              u > 0.78
                ? Math.max(0, 1 - (u - 0.78) / (0.3 - Math.min(0.14, (Math.abs(offX) / effHalf) * 0.14)))
                : 1;
            if (fadeFoot <= 0.05) continue;

            const lane = Math.floor((offX + 32) / 2.5);
            const fall = Math.pow(Math.max(0, uc * len) + 2, 0.84) * 1.95;
            const speed = hash01(lane * 7.3 + j * 31.1) < 0.38 ? 2 : 1;
            const v = fall - (speed * PATTERN * f) / FRAMES + hash01(lane * 3.1 + j * 5.7) * PATTERN;
            const cell = Math.floor((((v % PATTERN) + PATTERN) % PATTERN) / CELL);
            const pick = hash01(lane * 17.7 + cell * 5.3 + j * 101.3);

            let r = 56;
            let g = 158;
            let b = 218;
            const edgeFrac = Math.abs(offX) / Math.max(1, effHalf);

            if (uc < 0.09) {
              // Bright cresting whitewater lip right where the water spills out of the sill / porthole
              r = 226;
              g = 246;
              b = 255;
            } else if (edgeFrac > 0.82 && u < 0.8) {
              // Crisp pixel-art edge definition: bright sunlit foam on upper-left edge, deep marine shadow on lower-right
              if (offX < 0) {
                r = 186;
                g = 236;
                b = 255;
              } else {
                r = 16;
                g = 64;
                b = 128;
              }
            } else if (pick < 0.34) {
              // Fast whitewater foam streak
              r = 236;
              g = 250;
              b = 255;
            } else if (pick < 0.62) {
              // Deep sapphire water trough streak
              r = 22;
              g = 94;
              b = 158;
            } else {
              // Mid-tone turquoise cascade body
              r = 68;
              g = 176;
              b = 232;
            }

            const a = Math.round(255 * Math.min(1, fadeFoot));
            for (let dy = 0; dy < 2 && byPx + dy < h; dy++) {
              for (let dx = 0; dx < 2 && bxPx + dx < w; dx++) {
                const idx = ((byPx + dy) * w + (bxPx + dx)) * 4;
                o[idx] = r;
                o[idx + 1] = g;
                o[idx + 2] = b;
                o[idx + 3] = a;
              }
            }
          }
        }

        fg.putImageData(out, 0, 0);
        frames.push(fc);
      }

      this.built.push({ jet, x: x0, y: y0, len, ux, uy, frames });
    });
  }

  /** Draw over the ship art & window sills, moving and rolling in lockstep with the hull. */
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

    // Crisp pixel droplets thrown off the sides of the pouring cascade
    for (let i = 0; i < 6; i++) {
      const seed = j * 13.7 + i * 3.1;
      const life = (t * (1.25 + (i % 3) * 0.3) + hash01(seed) * 7) % 1;
      const s0 = len * (0.14 + 0.56 * hash01(seed + 1.9));
      const side = i % 2 ? 1 : -1;
      const half = jet.halfMouth + (jet.halfBase - jet.halfMouth) * (s0 / len);
      const sx = jet.mouth[0] + ux * s0 + nx * side * half * 0.72;
      const sy = jet.mouth[1] + uy * s0 + ny * side * half * 0.72;
      const vx = nx * side * 22 + ux * 26 - 6;
      const vy = ny * side * 22 + uy * 26 - 14;
      const tt = life * 0.58;
      dot(sx + vx * tt, sy + vy * tt + 108 * tt * tt, i % 4 === 0 ? 4 : 2, (1 - life) * 0.88);
    }

    // Hopping whitewater foam right where each jet punches into the sea
    for (let i = 0; i < 6; i++) {
      const seed = j * 29.3 + i * 7.7;
      const life = (t * (1.55 + (i % 2) * 0.45) + hash01(seed) * 5) % 1;
      const spread = (hash01(seed + 2.3) - 0.5) * jet.halfBase * 2.0;
      const fx = jet.base[0] + nx * spread + (hash01(seed + 4.1) - 0.5) * 9 * life;
      const fy = jet.base[1] + ny * spread - 2 - Math.sin(life * Math.PI) * (6 + hash01(seed + 6.2) * 10);
      dot(fx, fy, i % 3 === 0 ? 4 : 2, (1 - life) * 0.85);
    }
  }
}
