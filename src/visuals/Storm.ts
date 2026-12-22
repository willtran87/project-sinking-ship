/**
 * The storm over the sea, shared by the title, the voyage screen and the opening's gate: slanting rain
 * in three depths, and lightning (a forked bolt in the far sky, with a double flash). The bolt is
 * drawn in the painted scene's coordinates; the rain in screen pixels.
 */

/** A fixed pseudo-random number in [0, 1) for each n, so each raindrop keeps its own speed and place. */
export function noise01(n: number): number {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

/**
 * The rain, as on the title: slanting streaks, each with its own speed and length, in three depths.
 * Far rain is fine, faint and slower; near rain longer, brighter and faster. `perScreen` is how many
 * streaks fill a 1600 x 900 window (scaled to the window's area).
 */
const RAIN_LAYERS = [
  { perScreen: 160, speed: [560, 820], len: [9, 16], width: 1.2, color: 'rgba(170, 200, 250, 0.2)' },
  { perScreen: 150, speed: [880, 1360], len: [16, 32], width: 1.9, color: 'rgba(186, 214, 255, 0.32)' },
  { perScreen: 18, speed: [1300, 1700], len: [36, 56], width: 2.2, color: 'rgba(214, 232, 255, 0.4)' },
] as const;
const RAIN_SLANT = 0.3;

/**
 * Precomputed per-layer raindrop tables: 4 floats per drop `[speed, len, yFrac, xFrac]`, grown on
 * demand so `drawRain` never runs ~1,300 `Math.sin` calls or allocates 3 `Path2D`s per frame.
 */
const rainTables: Array<Float32Array> = [new Float32Array(0), new Float32Array(0), new Float32Array(0)];

export function getRainTable(layerIdx: number, count: number): Float32Array {
  const existing = rainTables[layerIdx];
  const needed = count * 4;
  if (existing.length >= needed) return existing;
  const layer = RAIN_LAYERS[layerIdx];
  const table = new Float32Array(needed);
  const speedSpan = layer.speed[1] - layer.speed[0];
  const lenSpan = layer.len[1] - layer.len[0];
  for (let i = 0; i < count; i++) {
    const seed = i + layerIdx * 1000;
    const o = i * 4;
    table[o] = layer.speed[0] + noise01(seed) * speedSpan;
    table[o + 1] = layer.len[0] + noise01(seed + 400) * lenSpan;
    table[o + 2] = noise01(seed + 200);
    table[o + 3] = noise01(seed + 100);
  }
  rainTables[layerIdx] = table;
  return table;
}

/**
 * Lightning, as on the title: one strike roughly every 13 seconds, at an unpredictable moment. Returns
 * where this strike is in its life (`local`, or -1 between strikes) and how bright its flash is: a
 * sharp first flash, then a softer second one.
 */
export function lightningAt(t: number): { k: number; local: number; flash: number } {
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
export function drawLightningBolt(ctx: CanvasRenderingContext2D, storm: { k: number; local: number; flash: number }, v: { x: number; y: number; w: number; h: number }): void {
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

/** Rain over the whole window, in screen pixels (the transform is set here). */
export function drawRain(ctx: CanvasRenderingContext2D, t: number, cssW: number, cssH: number, dpr: number): void {
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const area = (cssW * cssH) / (1600 * 900);
  const span = cssW + cssH * RAIN_SLANT;
  const hWrap = cssH + 80;
  const xBase = cssH * RAIN_SLANT * 0.5;
  const tDrift = t * 40;
  ctx.lineCap = 'round';
  for (let li = 0; li < RAIN_LAYERS.length; li++) {
    const layer = RAIN_LAYERS[li];
    const n = Math.round(layer.perScreen * area);
    if (n <= 0) continue;
    const table = getRainTable(li, n);
    ctx.beginPath();
    for (let i = 0; i < n; i++) {
      const o = i * 4;
      const speed = table[o];
      const len = table[o + 1];
      const y = ((table[o + 2] * cssH + t * speed) % hWrap) - 40;
      const x = ((table[o + 3] * span + tDrift) % span) - y * RAIN_SLANT + xBase;
      ctx.moveTo(x, y);
      ctx.lineTo(x - len * RAIN_SLANT, y + len);
    }
    ctx.lineWidth = layer.width;
    ctx.strokeStyle = layer.color;
    ctx.stroke();
  }
}
