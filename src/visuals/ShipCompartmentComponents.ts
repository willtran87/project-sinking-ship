import Phaser from 'phaser';

export const COMPARTMENT_PROP_KEYS = [
  'comp_espresso_bar',
  'comp_lounge_chair',
  'comp_potted_plant',
  'comp_porthole',
  'comp_ui_desk',
  'comp_kanban_board',
  'comp_helm_console',
  'comp_ships_wheel',
  'comp_steam_boiler',
  'comp_valve_wheel',
  'comp_server_rack',
  'comp_cooling_unit',
  'comp_wall_lamp',
  'comp_hull_breach',
  'comp_loot_crate',
] as const;

export function preloadShipCompartmentProps(scene: Phaser.Scene): void {
  for (const key of COMPARTMENT_PROP_KEYS) {
    scene.load.image(key, `assets/props/${key}.png`);
  }
}

export function registerShipCompartmentAssets(scene: Phaser.Scene): void {
  for (const key of COMPARTMENT_PROP_KEYS) {
    if (scene.textures.exists(key)) {
      scene.textures.get(key).setFilter(Phaser.Textures.FilterMode.NEAREST);
    }
  }

  buildPlainCompartmentShells(scene);
  buildPixelSteamAndMountSprites(scene);
  buildTacticalRoomPropSprites(scene);
  buildAnimatedComponentVariants(scene);
}

type PxRect = [number, number, number, number, string];

function registerPxRectSprite(
  scene: Phaser.Scene,
  key: string,
  w: number,
  h: number,
  rects: PxRect[],
): void {
  if (scene.textures.exists(key)) return;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  for (const [x, y, rw, rh, col] of rects) {
    ctx.fillStyle = col;
    ctx.fillRect(x, y, rw, rh);
  }
  registerCrispCanvas(scene, key, c, 2);
}

/**
 * Hand-placed pixel-art props for the rooms added by the 12-compartment layout:
 * Comms Room chat wall, Galley shelf, Bilge pump, Cargo crate stack and the AI Lounge demo screen.
 * Same chunky outline + 3-tone shading language as the loaded `comp_*` props.
 */
function buildTacticalRoomPropSprites(scene: Phaser.Scene): void {
  const OUT = '#070b16';

  // ---- Comms Room: wall of three chat-client monitors (2 frames: unread badge + typing line) ----
  for (let f = 0; f < 2; f++) {
    const rects: PxRect[] = [
      // wall bracket rail + drop arms
      [2, 2, 44, 2, '#334155'],
      [2, 3, 44, 1, '#1e293b'],
      [8, 4, 2, 2, '#475569'],
      [23, 4, 2, 2, '#475569'],
      [38, 4, 2, 2, '#475569'],
    ];
    for (let m = 0; m < 3; m++) {
      const mx = 1 + m * 15;
      const my = 6;
      rects.push(
        [mx, my, 16, 13, OUT],
        [mx + 1, my + 1, 14, 11, '#1e1b2e'],
        // aubergine channel sidebar
        [mx + 1, my + 1, 4, 11, '#4a154b'],
        [mx + 2, my + 3, 2, 1, '#c4b5fd'],
        [mx + 2, my + 5, 2, 1, '#7c5a86'],
        [mx + 2, my + 7, 2, 1, '#7c5a86'],
        [mx + 2, my + 9, 2, 1, m === f ? '#f43f5e' : '#7c5a86'],
        // message rows: avatar square + text line
        [mx + 6, my + 2, 2, 2, m === 0 ? '#38bdf8' : m === 1 ? '#fbbf24' : '#34d399'],
        [mx + 9, my + 2, 5, 1, '#e2e8f0'],
        [mx + 9, my + 3, 3, 1, '#94a3b8'],
        [mx + 6, my + 5, 2, 2, m === 0 ? '#f472b6' : m === 1 ? '#34d399' : '#38bdf8'],
        [mx + 9, my + 5, 4, 1, '#e2e8f0'],
        [mx + 9, my + 6, 5, 1, '#94a3b8'],
        // composer box (typing caret blinks per frame)
        [mx + 6, my + 9, 8, 2, '#312e4a'],
        [mx + 7 + ((m + f) % 2) * 3, my + 9, 2, 1, '#e2e8f0'],
        // glass glint
        [mx + 13, my + 1, 1, 2, '#6d5a8a'],
      );
      // unread notification bubble on one monitor per frame
      if ((m + f) % 3 === 0) {
        rects.push([mx + 12, my - 1, 4, 4, OUT], [mx + 13, my, 2, 2, '#f43f5e']);
      }
    }
    registerPxRectSprite(scene, `tex_px_comms_screens_${f}`, 48, 20, rects);
  }

  // ---- Comms Room: patch-panel desk with headset + cable spool ----
  registerPxRectSprite(scene, 'tex_px_comms_desk', 34, 24, [
    [1, 9, 32, 15, OUT],
    [2, 10, 30, 3, '#64748b'],
    [2, 10, 30, 1, '#94a3b8'],
    [3, 13, 28, 10, '#1e293b'],
    [3, 13, 28, 1, '#0f172a'],
    // patch panel ports
    [5, 15, 2, 2, '#38bdf8'],
    [9, 15, 2, 2, '#34d399'],
    [13, 15, 2, 2, '#fbbf24'],
    [17, 15, 2, 2, '#38bdf8'],
    [21, 15, 2, 2, '#f43f5e'],
    [25, 15, 2, 2, '#34d399'],
    [5, 19, 22, 1, '#334155'],
    [5, 21, 22, 1, '#334155'],
    // headset resting on the desk
    [6, 4, 8, 6, OUT],
    [7, 5, 6, 1, '#cbd5e1'],
    [7, 6, 1, 3, '#cbd5e1'],
    [12, 6, 1, 3, '#cbd5e1'],
    [6, 7, 2, 3, '#f43f5e'],
    [12, 7, 2, 3, '#f43f5e'],
    // cable spool
    [20, 3, 10, 7, OUT],
    [21, 4, 8, 5, '#b45309'],
    [22, 5, 6, 3, '#f59e0b'],
    [24, 6, 2, 1, '#451a03'],
  ]);

  // ---- Galley: wall shelf with mugs, bean jars and a hanging order ticket ----
  registerPxRectSprite(scene, 'tex_px_galley_shelf', 40, 22, [
    [0, 9, 40, 3, OUT],
    [1, 9, 38, 2, '#92643a'],
    [1, 9, 38, 1, '#c08a52'],
    [0, 19, 40, 3, OUT],
    [1, 19, 38, 2, '#92643a'],
    [1, 19, 38, 1, '#c08a52'],
    [3, 11, 2, 8, '#5a3a1e'],
    [35, 11, 2, 8, '#5a3a1e'],
    // top row: bean jars
    [3, 2, 7, 7, OUT],
    [4, 3, 5, 5, '#7c2d12'],
    [4, 3, 5, 1, '#e2e8f0'],
    [5, 5, 3, 2, '#451a03'],
    [12, 3, 6, 6, OUT],
    [13, 4, 4, 4, '#a16207'],
    [13, 4, 4, 1, '#e2e8f0'],
    [20, 1, 7, 8, OUT],
    [21, 2, 5, 6, '#e2e8f0'],
    [22, 4, 3, 2, '#38bdf8'],
    [29, 4, 8, 5, OUT],
    [30, 5, 6, 3, '#f8fafc'],
    [30, 7, 6, 1, '#cbd5e1'],
    // bottom row: mugs
    [6, 13, 6, 6, OUT],
    [7, 14, 4, 4, '#f8fafc'],
    [11, 15, 2, 2, '#f8fafc'],
    [8, 14, 2, 1, '#451a03'],
    [15, 13, 6, 6, OUT],
    [16, 14, 4, 4, '#f43f5e'],
    [20, 15, 2, 2, '#f43f5e'],
    [24, 13, 6, 6, OUT],
    [25, 14, 4, 4, '#38bdf8'],
    [29, 15, 2, 2, '#38bdf8'],
  ]);

  // ---- Bilge Pump Room: riveted centrifugal pump with flywheel (2 frames) ----
  for (let f = 0; f < 2; f++) {
    const rects: PxRect[] = [
      // skid base
      [1, 27, 36, 5, OUT],
      [2, 28, 34, 3, '#334155'],
      [2, 28, 34, 1, '#64748b'],
      [4, 30, 3, 1, '#0f172a'],
      [31, 30, 3, 1, '#0f172a'],
      // motor barrel
      [15, 11, 21, 17, OUT],
      [16, 12, 19, 15, '#166534'],
      [16, 12, 19, 3, '#22c55e'],
      [16, 12, 19, 1, '#86efac'],
      [16, 24, 19, 3, '#14532d'],
      [19, 15, 1, 9, '#14532d'],
      [23, 15, 1, 9, '#14532d'],
      [27, 15, 1, 9, '#14532d'],
      [31, 15, 1, 9, '#14532d'],
      // hazard data plate
      [28, 17, 5, 4, '#fde047'],
      [29, 18, 3, 2, '#451a03'],
      // volute casing + flywheel
      [2, 9, 16, 19, OUT],
      [3, 10, 14, 17, '#475569'],
      [4, 11, 12, 15, '#64748b'],
      [5, 12, 10, 13, '#1e293b'],
      [9, 17, 2, 3, '#fbbf24'],
      // discharge riser + flange
      [6, 1, 8, 9, OUT],
      [7, 2, 6, 8, '#b45309'],
      [8, 2, 2, 8, '#f59e0b'],
      [5, 4, 10, 3, OUT],
      [6, 5, 8, 1, '#94a3b8'],
      // pressure gauge
      [20, 3, 8, 8, OUT],
      [21, 4, 6, 6, '#f8fafc'],
      [23, 9, 2, 3, '#94a3b8'],
    ];
    // rotating flywheel spokes (plus vs. cross) + gauge needle twitch
    if (f === 0) {
      rects.push([9, 13, 2, 11, '#cbd5e1'], [5, 17, 10, 3, '#cbd5e1']);
      rects.push([24, 5, 1, 3, '#dc2626'], [23, 7, 1, 1, '#dc2626']);
    } else {
      rects.push(
        [6, 13, 2, 2, '#cbd5e1'],
        [8, 15, 2, 2, '#cbd5e1'],
        [12, 13, 2, 2, '#cbd5e1'],
        [11, 15, 1, 2, '#cbd5e1'],
        [6, 22, 2, 2, '#cbd5e1'],
        [8, 20, 2, 2, '#cbd5e1'],
        [12, 22, 2, 2, '#cbd5e1'],
        [11, 20, 1, 2, '#cbd5e1'],
      );
      rects.push([24, 5, 1, 2, '#dc2626'], [25, 6, 1, 2, '#dc2626']);
    }
    rects.push([9, 17, 2, 3, '#fbbf24']);
    registerPxRectSprite(scene, `tex_px_bilge_pump_${f}`, 38, 32, rects);
  }

  // ---- Cargo Hold: strapped crate stack with stencils and a cargo net ----
  registerPxRectSprite(scene, 'tex_px_cargo_crates', 44, 34, [
    // bottom-left crate
    [0, 17, 21, 17, OUT],
    [1, 18, 19, 15, '#8a5a2b'],
    [1, 18, 19, 2, '#b07a3f'],
    [1, 31, 19, 2, '#5e3b1a'],
    [1, 24, 19, 1, '#5e3b1a'],
    [6, 18, 1, 15, '#5e3b1a'],
    [14, 18, 1, 15, '#5e3b1a'],
    [8, 26, 5, 3, '#1c1917'],
    [9, 27, 3, 1, '#fde047'],
    // bottom-right crate (steel-banded)
    [22, 15, 22, 19, OUT],
    [23, 16, 20, 17, '#6b4423'],
    [23, 16, 20, 2, '#9a6a36'],
    [23, 31, 20, 2, '#472b12'],
    [23, 21, 20, 2, '#64748b'],
    [23, 27, 20, 2, '#64748b'],
    [23, 21, 20, 1, '#94a3b8'],
    [23, 27, 20, 1, '#94a3b8'],
    [30, 23, 6, 4, '#f8fafc'],
    [31, 24, 4, 1, '#dc2626'],
    [31, 25, 2, 1, '#1c1917'],
    // top crate
    [9, 2, 22, 16, OUT],
    [10, 3, 20, 14, '#a16b33'],
    [10, 3, 20, 2, '#c98f4f'],
    [10, 15, 20, 2, '#6e4520'],
    [10, 9, 20, 1, '#6e4520'],
    [16, 3, 1, 14, '#6e4520'],
    [23, 3, 1, 14, '#6e4520'],
    // "FRAGILE" arrow stencil
    [18, 5, 4, 1, '#1c1917'],
    [19, 4, 2, 1, '#1c1917'],
    [19, 6, 2, 2, '#1c1917'],
    // cargo net draped over the top crate corner
    [26, 2, 1, 14, '#d6c7a1'],
    [29, 2, 1, 14, '#d6c7a1'],
    [24, 6, 7, 1, '#d6c7a1'],
    [24, 11, 7, 1, '#d6c7a1'],
  ]);

  // ---- AI Lounge: wall-mounted demo screen with a hockey-stick chart (2 frames) ----
  for (let f = 0; f < 2; f++) {
    const bars: PxRect[] = [];
    const heights = f === 0 ? [2, 3, 3, 5, 8] : [2, 3, 4, 6, 10];
    heights.forEach((bh, i) => {
      bars.push([6 + i * 5, 15 - bh, 3, bh, i === heights.length - 1 ? '#f0abfc' : '#a78bfa']);
    });
    registerPxRectSprite(scene, `tex_px_ai_screen_${f}`, 36, 22, [
      [0, 0, 36, 20, OUT],
      [1, 1, 34, 18, '#3b0764'],
      [2, 2, 32, 16, '#1e1033'],
      [2, 2, 32, 3, '#581c87'],
      // "AI" title glyphs
      [4, 3, 1, 1, '#fdf4ff'],
      [5, 3, 1, 1, '#f0abfc'],
      [7, 3, 1, 1, '#fdf4ff'],
      [10, 3, 8, 1, '#c084fc'],
      // sparkle
      [28, 6 + f, 3, 1, '#fde047'],
      [29, 5 + f, 1, 3, '#fde047'],
      // baseline + bars
      [4, 16, 28, 1, '#6b21a8'],
      ...bars,
      // stand bracket
      [15, 20, 6, 2, OUT],
      [16, 20, 4, 1, '#64748b'],
    ]);
  }
}

function registerCrispCanvas(
  scene: Phaser.Scene,
  key: string,
  srcCanvas: HTMLCanvasElement,
  scale = 1,
): void {
  if (scene.textures.exists(key)) return;
  const w = srcCanvas.width * scale;
  const h = srcCanvas.height * scale;
  const tex = scene.textures.createCanvas(key, w, h);
  if (!tex) return;
  const ctx = tex.getContext();
  ctx.imageSmoothingEnabled = false;
  ctx.clearRect(0, 0, w, h);
  ctx.drawImage(srcCanvas, 0, 0, w, h);
  tex.setFilter(Phaser.Textures.FilterMode.NEAREST);
  tex.refresh();
}

interface PlainShellTheme {
  key: string;
  w: number;
  h: number;
  wallTop: string;
  wallMain: string;
  wallSeam: string;
  wallHighlight: string;
  dadoRail: string;
  wainscot: string;
  baseboard: string;
  floorTop: string;
  floorMain: string;
  floorSeam: string;
  panelStride: number;
  rivets?: boolean;
}

/**
 * Builds calm, plain, architectural pixel-art compartment backgrounds (wall panels, subtle trim,
 * and clean deck floor strip — ZERO baked furniture or clutter) so layered HD pixel-art components
 * read with crisp contrast and authentic cohesion.
 */
function buildPlainCompartmentShells(scene: Phaser.Scene): void {
  const themes: PlainShellTheme[] = [
    {
      key: 'tex_plain_recruiter_lounge',
      w: 244,
      h: 108,
      wallTop: '#241711',
      wallMain: '#2F1F17',
      wallSeam: '#231610',
      wallHighlight: '#3A271D',
      dadoRail: '#6B4829',
      wainscot: '#251812',
      baseboard: '#170E0B',
      floorTop: '#6E4528',
      floorMain: '#53331D',
      floorSeam: '#3D2414',
      panelStride: 49,
    },
    {
      key: 'tex_plain_promenade',
      w: 244,
      h: 112,
      wallTop: '#151E30',
      wallMain: '#1B263B',
      wallSeam: '#131B2B',
      wallHighlight: '#22304A',
      dadoRail: '#324466',
      wainscot: '#141D2E',
      baseboard: '#0C121E',
      floorTop: '#593C28',
      floorMain: '#432C1D',
      floorSeam: '#2E1E13',
      panelStride: 49,
    },
    {
      key: 'tex_plain_lounge',
      w: 244,
      h: 112,
      wallTop: '#1E121B',
      wallMain: '#271824',
      wallSeam: '#1B1019',
      wallHighlight: '#32202E',
      dadoRail: '#6B4C2B',
      wainscot: '#1E121B',
      baseboard: '#120A10',
      floorTop: '#6E2230',
      floorMain: '#4F1822',
      floorSeam: '#360F17',
      panelStride: 49,
    },
    {
      key: 'tex_plain_infra',
      w: 244,
      h: 112,
      wallTop: '#17252B',
      wallMain: '#1F3038',
      wallSeam: '#152228',
      wallHighlight: '#273C46',
      dadoRail: '#334C57',
      wainscot: '#18262C',
      baseboard: '#0E171B',
      floorTop: '#2B3644',
      floorMain: '#1D2530',
      floorSeam: '#121820',
      panelStride: 49,
      rivets: true,
    },
    {
      key: 'tex_plain_platform',
      w: 244,
      h: 112,
      wallTop: '#11192B',
      wallMain: '#172136',
      wallSeam: '#101726',
      wallHighlight: '#1E2B45',
      dadoRail: '#2A3B5E',
      wainscot: '#121A2B',
      baseboard: '#0A0F1A',
      floorTop: '#23304A',
      floorMain: '#172033',
      floorSeam: '#0E1524',
      panelStride: 49,
      rivets: true,
    },
    {
      // Navigation Bridge: officer-navy panelling over warm teak decking
      key: 'tex_plain_bridge',
      w: 244,
      h: 108,
      wallTop: '#101B2E',
      wallMain: '#16263F',
      wallSeam: '#0E1829',
      wallHighlight: '#1F3352',
      dadoRail: '#8A6A34',
      wainscot: '#13203A',
      baseboard: '#0A111E',
      floorTop: '#7A5230',
      floorMain: '#5A3B21',
      floorSeam: '#3F2815',
      panelStride: 49,
    },
    {
      // Comms Room: aubergine chat-client gloom over anti-static tiles
      key: 'tex_plain_comms',
      w: 244,
      h: 112,
      wallTop: '#1A1026',
      wallMain: '#231633',
      wallSeam: '#170D22',
      wallHighlight: '#2E1D43',
      dadoRail: '#4A2F6B',
      wainscot: '#1A1026',
      baseboard: '#0F0817',
      floorTop: '#2C3A4A',
      floorMain: '#1E2834',
      floorSeam: '#121922',
      panelStride: 49,
    },
    {
      // Espresso Galley: warm tile wall over checker-toned deck
      key: 'tex_plain_galley',
      w: 244,
      h: 112,
      wallTop: '#2A1D14',
      wallMain: '#35261A',
      wallSeam: '#261A11',
      wallHighlight: '#423022',
      dadoRail: '#7A5A30',
      wainscot: '#2A1D14',
      baseboard: '#170F0A',
      floorTop: '#4B4F58',
      floorMain: '#33363E',
      floorSeam: '#22242A',
      panelStride: 49,
    },
    {
      // Server Room: cold-aisle blue steel
      key: 'tex_plain_server',
      w: 244,
      h: 112,
      wallTop: '#0D1626',
      wallMain: '#121D31',
      wallSeam: '#0B1322',
      wallHighlight: '#1A2942',
      dadoRail: '#24507A',
      wainscot: '#0E1728',
      baseboard: '#080D18',
      floorTop: '#1F3550',
      floorMain: '#152439',
      floorSeam: '#0C1726',
      panelStride: 49,
      rivets: true,
    },
    {
      // Bilge Pump Room: algae-green wet steel
      key: 'tex_plain_bilge',
      w: 244,
      h: 112,
      wallTop: '#12231F',
      wallMain: '#182E29',
      wallSeam: '#10201C',
      wallHighlight: '#213C35',
      dadoRail: '#3B5A45',
      wainscot: '#132520',
      baseboard: '#0A1613',
      floorTop: '#2A3A3A',
      floorMain: '#1B2828',
      floorSeam: '#111A1A',
      panelStride: 49,
      rivets: true,
    },
    {
      // Cargo Hold: rust-brown plate over timber dunnage
      key: 'tex_plain_cargo',
      w: 244,
      h: 112,
      wallTop: '#21160F',
      wallMain: '#2B1D14',
      wallSeam: '#1D130C',
      wallHighlight: '#38271B',
      dadoRail: '#5A3A22',
      wainscot: '#22170F',
      baseboard: '#130C07',
      floorTop: '#5A4630',
      floorMain: '#3F301F',
      floorSeam: '#2A1F13',
      panelStride: 49,
      rivets: true,
    },
  ];

  for (const th of themes) {
    if (scene.textures.exists(th.key)) continue;
    const c = document.createElement('canvas');
    c.width = th.w;
    c.height = th.h;
    const ctx = c.getContext('2d')!;
    ctx.imageSmoothingEnabled = false;

    const floorH = 13;
    const floorY = th.h - floorH;
    const dadoY = floorY - 24;

    // 1. Calm plain upper wall field + recessed ceiling deck-joists & soft architectural AO
    ctx.fillStyle = th.wallMain;
    ctx.fillRect(0, 0, th.w, dadoY);
    ctx.fillStyle = th.wallTop;
    ctx.fillRect(0, 0, th.w, 9);
    ctx.fillStyle = th.wallSeam;
    ctx.fillRect(0, 9, th.w, 2);
    // Overhead recessed deck-joist bays & subtle conduit pipe
    for (let jx = 14; jx < th.w - 18; jx += 46) {
      ctx.fillStyle = th.baseboard;
      ctx.fillRect(jx, 1, 34, 6);
      ctx.fillStyle = th.wallHighlight;
      ctx.fillRect(jx, 7, 34, 1);
    }
    ctx.fillStyle = th.dadoRail;
    ctx.fillRect(0, 11, th.w, 1);

    // 2. Subtle architectural bulkhead panel seams
    for (let x = th.panelStride; x < th.w - 8; x += th.panelStride) {
      ctx.fillStyle = th.wallSeam;
      ctx.fillRect(x, 12, 1, dadoY - 12);
      ctx.fillStyle = th.wallHighlight;
      ctx.fillRect(x + 1, 12, 1, dadoY - 12);

      if (th.rivets) {
        ctx.fillStyle = th.wallHighlight;
        for (const ry of [17, dadoY - 8]) {
          ctx.fillRect(x - 4, ry, 2, 2);
          ctx.fillRect(x + 3, ry, 2, 2);
        }
      }
    }

    // Soft left/right bulkhead corner ambient occlusion so rooms feel recessed into the hull
    ctx.fillStyle = 'rgba(4, 8, 18, 0.34)';
    ctx.fillRect(0, 0, 5, floorY);
    ctx.fillRect(th.w - 5, 0, 5, floorY);
    ctx.fillStyle = 'rgba(4, 8, 18, 0.16)';
    ctx.fillRect(5, 0, 5, floorY);
    ctx.fillRect(th.w - 10, 0, 5, floorY);

    // 3. Clean lower wainscot & warm brass/steel dado rail
    ctx.fillStyle = th.dadoRail;
    ctx.fillRect(0, dadoY, th.w, 2);
    ctx.fillStyle = 'rgba(254, 240, 138, 0.16)';
    ctx.fillRect(0, dadoY, th.w, 1);
    ctx.fillStyle = th.wallSeam;
    ctx.fillRect(0, dadoY + 2, th.w, 1);
    ctx.fillStyle = th.wainscot;
    ctx.fillRect(0, dadoY + 3, th.w, floorY - (dadoY + 3));
    for (let x = Math.floor(th.panelStride * 0.5); x < th.w - 8; x += th.panelStride) {
      ctx.fillStyle = th.wallSeam;
      ctx.fillRect(x, dadoY + 5, 1, floorY - dadoY - 8);
    }

    // 4. Baseboard + crisp deck floor planks/plates
    ctx.fillStyle = th.baseboard;
    ctx.fillRect(0, floorY - 3, th.w, 3);

    ctx.fillStyle = th.floorMain;
    ctx.fillRect(0, floorY, th.w, floorH);
    ctx.fillStyle = th.floorTop;
    ctx.fillRect(0, floorY, th.w, 2);
    ctx.fillStyle = th.floorSeam;
    ctx.fillRect(0, floorY + 6, th.w, 1);
    for (let fx = 28; fx < th.w; fx += 48) {
      ctx.fillStyle = th.floorSeam;
      ctx.fillRect(fx, floorY + 2, 1, 4);
      ctx.fillRect((fx + 24) % th.w, floorY + 7, 1, floorH - 7);
    }

    registerCrispCanvas(scene, th.key, c, 2);
  }
}

/**
 * Hand-crafted pixel-art steam curl sprites & iron pipe mounting flange so steam & valves
 * look like authentic pixel-art sprites rather than raw rectangles.
 */
function buildPixelSteamAndMountSprites(scene: Phaser.Scene): void {
  const steamPatterns: Array<Array<[number, number, number, number, string]>> = [
    [
      [6, 11, 4, 3, '#cbd5e1'],
      [7, 10, 3, 2, '#f8fafc'],
      [5, 8, 5, 3, '#e2e8f0'],
      [6, 7, 3, 2, '#ffffff'],
    ],
    [
      [7, 10, 3, 2, '#94a3b8'],
      [5, 6, 6, 4, '#e2e8f0'],
      [6, 5, 4, 3, '#f8fafc'],
      [8, 3, 4, 3, '#cbd5e1'],
    ],
    [
      [4, 5, 5, 3, '#cbd5e1'],
      [7, 2, 6, 4, '#e2e8f0'],
      [8, 2, 4, 2, '#f8fafc'],
    ],
    [
      [5, 2, 4, 2, '#94a3b8'],
      [9, 1, 4, 2, '#cbd5e1'],
    ],
  ];

  steamPatterns.forEach((rects, idx) => {
    const key = `tex_px_steam_${idx}`;
    if (scene.textures.exists(key)) return;
    const c = document.createElement('canvas');
    c.width = 16;
    c.height = 16;
    const ctx = c.getContext('2d')!;
    ctx.imageSmoothingEnabled = false;
    for (const [x, y, w, h, col] of rects) {
      ctx.fillStyle = col;
      ctx.fillRect(x, y, w, h);
    }
    registerCrispCanvas(scene, key, c, 2);
  });

  if (!scene.textures.exists('tex_px_valve_mount')) {
    const c = document.createElement('canvas');
    c.width = 24;
    c.height = 42;
    const ctx = c.getContext('2d')!;
    ctx.imageSmoothingEnabled = false;
    // Vertical copper/iron standpipe bolted into the floor behind the red valve wheel
    ctx.fillStyle = '#070b16';
    ctx.fillRect(7, 4, 10, 38);
    ctx.fillRect(3, 38, 18, 4);
    ctx.fillStyle = '#92400e';
    ctx.fillRect(8, 5, 8, 33);
    ctx.fillStyle = '#d97706';
    ctx.fillRect(9, 5, 3, 33);
    ctx.fillStyle = '#fde68a';
    ctx.fillRect(10, 5, 1, 33);
    // Bolted steel floor flange & collar
    ctx.fillStyle = '#334155';
    ctx.fillRect(6, 18, 12, 4);
    ctx.fillRect(4, 39, 16, 2);
    registerCrispCanvas(scene, 'tex_px_valve_mount', c, 2);
  }
}

function getSourceCanvas(scene: Phaser.Scene, key: string): HTMLCanvasElement | null {
  if (!scene.textures.exists(key)) return null;
  const img = scene.textures.get(key).getSourceImage() as HTMLImageElement | HTMLCanvasElement;
  if (!img || !img.width || !img.height) return null;
  const c = document.createElement('canvas');
  c.width = img.width;
  c.height = img.height;
  const ctx = c.getContext('2d', { willReadFrequently: true })!;
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(img, 0, 0);
  return c;
}

function cloneAndMutatePixels(
  base: HTMLCanvasElement,
  mutate: (
    data: Uint8ClampedArray,
    w: number,
    h: number,
    src: Uint8ClampedArray,
  ) => void,
): HTMLCanvasElement {
  const w = base.width;
  const h = base.height;
  const srcCtx = base.getContext('2d', { willReadFrequently: true })!;
  const srcImg = srcCtx.getImageData(0, 0, w, h);
  const outCanvas = document.createElement('canvas');
  outCanvas.width = w;
  outCanvas.height = h;
  const outCtx = outCanvas.getContext('2d')!;
  const outImg = outCtx.createImageData(w, h);
  outImg.data.set(srcImg.data);
  mutate(outImg.data, w, h, srcImg.data);
  outCtx.putImageData(outImg, 0, 0);
  return outCanvas;
}

/**
 * Generates pixel-integrated multi-frame sprite variants directly on each component's own pixel grid
 * so monitors, radar CRTs, server LEDs, boiler fireboxes, porthole water, plant fronds, and cage lamps
 * come alive naturally without a single floating vector circle or line!
 */
function buildAnimatedComponentVariants(scene: Phaser.Scene): void {
  // 1. Wall Lamp: subtle warm breathe + crimson SEV-1 alert bulb when flooded >= 3/4
  const lamp = getSourceCanvas(scene, 'comp_wall_lamp');
  if (lamp) {
    const lampDim = cloneAndMutatePixels(lamp, (dst, w, h) => {
      for (let i = 0; i < w * h * 4; i += 4) {
        if (dst[i + 3] < 128) continue;
        const r = dst[i];
        const g = dst[i + 1];
        const b = dst[i + 2];
        if (r > 200 && g > 130 && b < 120) {
          dst[i] = Math.round(r * 0.88);
          dst[i + 1] = Math.round(g * 0.84);
          dst[i + 2] = Math.round(b * 0.8);
        }
      }
    });
    const lampAlert = cloneAndMutatePixels(lamp, (dst, w, h) => {
      for (let i = 0; i < w * h * 4; i += 4) {
        if (dst[i + 3] < 128) continue;
        const r = dst[i];
        const g = dst[i + 1];
        const b = dst[i + 2];
        // Shift warm amber glass bulb pixels into deep crimson/scarlet emergency light while keeping brass cage!
        if (r > 185 && g > 115 && b < 110 && r - b > 95) {
          const lum = 0.35 * r + 0.55 * g + 0.1 * b;
          dst[i] = Math.min(255, Math.round(lum * 1.18 + 35));
          dst[i + 1] = Math.max(18, Math.round(lum * 0.24));
          dst[i + 2] = Math.max(24, Math.round(lum * 0.3));
        }
      }
    });
    registerCrispCanvas(scene, 'comp_wall_lamp_dim', lampDim);
    registerCrispCanvas(scene, 'comp_wall_lamp_alert', lampAlert);
  }

  // 2. Porthole: subtle ocean shimmer shift inside circular glass
  const porthole = getSourceCanvas(scene, 'comp_porthole');
  if (porthole) {
    for (const f of [1, 2]) {
      const shifted = cloneAndMutatePixels(porthole, (dst, w, h, src) => {
        const shiftPx = f * 3;
        for (let y = Math.floor(h * 0.48); y < Math.floor(h * 0.84); y++) {
          for (let x = Math.floor(w * 0.2); x < Math.floor(w * 0.8); x++) {
            const i = (y * w + x) * 4;
            const r = src[i];
            const g = src[i + 1];
            const b = src[i + 2];
            // Only water pixels inside the glass (blue dominant, not golden brass rim!)
            if (src[i + 3] > 200 && b > r + 18 && b > 42) {
              const sx = x - shiftPx;
              const si = (y * w + Math.max(0, sx)) * 4;
              if (src[si + 2] > src[si] + 18) {
                dst[i] = src[si];
                dst[i + 1] = src[si + 1];
                dst[i + 2] = src[si + 2];
              }
            }
          }
        }
      });
      registerCrispCanvas(scene, `comp_porthole_f${f}`, shifted);
    }
  }

  // 3. UI Workstation Desk: 3 pixel-art IDE/wireframe states inside the monitor screens + flood error screen
  const uiDesk = getSourceCanvas(scene, 'comp_ui_desk');
  if (uiDesk) {
    for (const f of [1, 2]) {
      const frame = cloneAndMutatePixels(uiDesk, (dst, w, h, src) => {
        for (let y = Math.floor(h * 0.06); y < Math.floor(h * 0.44); y++) {
          for (let x = Math.floor(w * 0.08); x < Math.floor(w * 0.78); x++) {
            const i = (y * w + x) * 4;
            const r = src[i];
            const g = src[i + 1];
            const b = src[i + 2];
            // Bright cyan or violet code/wireframe pixels inside the two monitors
            const isCyanCode = b > 175 && g > 145 && r < 110;
            const isPurpleCode = r > 110 && b > 175 && b > g + 35;
            if (isCyanCode || isPurpleCode) {
              const band = Math.floor(y / 6);
              if ((band + f) % 3 === 0 && x > w * 0.44) {
                // Toggle active syntax highlight line on right IDE monitor
                dst[i] = isCyanCode ? 52 : 56;
                dst[i + 1] = isCyanCode ? 211 : 189;
                dst[i + 2] = isCyanCode ? 153 : 248;
              } else if ((band + f) % 4 === 1 && x > w * 0.48) {
                // Dim typed line into dark IDE background for natural cursor/typing rhythm
                dst[i] = 19;
                dst[i + 1] = 36;
                dst[i + 2] = 68;
              }
            }
          }
        }
      });
      registerCrispCanvas(scene, `comp_ui_desk_f${f}`, frame);
    }

    const deskAlert = cloneAndMutatePixels(uiDesk, (dst, w, h, src) => {
      for (let y = Math.floor(h * 0.06); y < Math.floor(h * 0.44); y++) {
        for (let x = Math.floor(w * 0.08); x < Math.floor(w * 0.78); x++) {
          const i = (y * w + x) * 4;
          const r = src[i];
          const g = src[i + 1];
          const b = src[i + 2];
          if (b > 130 && b > r + 25) {
            dst[i] = Math.min(255, Math.round(b * 0.95));
            dst[i + 1] = Math.round(g * 0.28);
            dst[i + 2] = Math.round(r * 0.35 + 28);
          }
        }
      }
    });
    registerCrispCanvas(scene, 'comp_ui_desk_alert', deskAlert);
  }

  // 4. Bridge Command Console: pixel-integrated phosphor radar sweep & waveform states
  const consoleTex = getSourceCanvas(scene, 'comp_helm_console');
  if (consoleTex) {
    for (const f of [1, 2, 3]) {
      const frame = cloneAndMutatePixels(consoleTex, (dst, w, h, src) => {
        const radCx = w * 0.21;
        const radCy = h * 0.29;
        const targetAngle = -Math.PI * 0.25 + f * (Math.PI * 0.5);
        for (let y = Math.floor(h * 0.08); y < Math.floor(h * 0.52); y++) {
          for (let x = Math.floor(w * 0.08); x < Math.floor(w * 0.92); x++) {
            const i = (y * w + x) * 4;
            const r = src[i];
            const g = src[i + 1];
            const b = src[i + 2];
            // Left Green Radar CRT pixels
            if (x < w * 0.36 && g > r + 28 && g > b + 20) {
              const ang = Math.atan2(y - radCy, x - radCx);
              let diff = ang - targetAngle;
              while (diff > Math.PI) diff -= Math.PI * 2;
              while (diff < -Math.PI) diff += Math.PI * 2;
              const dist = Math.hypot(x - radCx, y - radCy);
              if (dist < w * 0.11 && diff >= -0.55 && diff <= 0.08) {
                const trail = 1 - Math.abs(diff) / 0.65;
                dst[i] = Math.round(30 + trail * 90);
                dst[i + 1] = Math.min(255, Math.round(130 + trail * 120));
                dst[i + 2] = Math.round(45 + trail * 55);
              } else if (g > 165) {
                // Soften static baked sweep arm into dark phosphor grid when rotated elsewhere
                dst[i] = 20;
                dst[i + 1] = 92;
                dst[i + 2] = 36;
              }
            }
            // Right Waveform CRT pixels (shift cyan/violet peaks)
            if (x > w * 0.64 && b > 140 && (b > g + 15 || g > 150)) {
              const waveShift = ((x + f * 7) % 16) < 8;
              if (waveShift && g > 140) {
                dst[i] = 168;
                dst[i + 1] = 85;
                dst[i + 2] = 247;
              } else if (!waveShift && r > 120) {
                dst[i] = 56;
                dst[i + 1] = 215;
                dst[i + 2] = 248;
              }
            }
          }
        }
      });
      registerCrispCanvas(scene, `comp_helm_console_f${f}`, frame);
    }
  }

  // 5. Steam Boiler: pulsing firebox embers inside the brass grate
  const boiler = getSourceCanvas(scene, 'comp_steam_boiler');
  if (boiler) {
    for (const f of [1, 2]) {
      const mult = f === 1 ? 1.18 : 0.78;
      const frame = cloneAndMutatePixels(boiler, (dst, w, h, src) => {
        for (let y = Math.floor(h * 0.62); y < Math.floor(h * 0.94); y++) {
          for (let x = Math.floor(w * 0.38); x < Math.floor(w * 0.68); x++) {
            const i = (y * w + x) * 4;
            const r = src[i];
            const g = src[i + 1];
            const b = src[i + 2];
            if (r > 175 && g > 75 && b < 95 && r > b + 95) {
              dst[i] = Math.min(255, Math.round(r * mult));
              dst[i + 1] = Math.min(245, Math.round(g * (mult * 0.96)));
            }
          }
        }
      });
      registerCrispCanvas(scene, `comp_steam_boiler_f${f}`, frame);
    }
  }

  // 6. Dual Server Rack: twinkling blade status LEDs + critical red alert state
  const rack = getSourceCanvas(scene, 'comp_server_rack');
  if (rack) {
    for (const f of [1, 2, 3]) {
      const frame = cloneAndMutatePixels(rack, (dst, w, h, src) => {
        for (let y = Math.floor(h * 0.08); y < Math.floor(h * 0.92); y++) {
          for (let x = Math.floor(w * 0.12); x < Math.floor(w * 0.88); x++) {
            const i = (y * w + x) * 4;
            const r = src[i];
            const g = src[i + 1];
            const b = src[i + 2];
            // Small bright green/cyan/amber blade LEDs (protect yellow patch cables x in specific lower-mid loop by checking saturation/hue)
            const isCyanOrGreenLed = (g > 155 || b > 165) && r < 95;
            if (isCyanOrGreenLed) {
              const cell = Math.floor(x / 6) + Math.floor(y / 8);
              if ((cell + f) % 4 === 0) {
                dst[i] = 28;
                dst[i + 1] = 48;
                dst[i + 2] = 74;
              } else if ((cell + f) % 5 === 1) {
                dst[i] = 52;
                dst[i + 1] = 235;
                dst[i + 2] = 168;
              }
            }
          }
        }
      });
      registerCrispCanvas(scene, `comp_server_rack_f${f}`, frame);
    }

    const rackAlert = cloneAndMutatePixels(rack, (dst, w, h, src) => {
      for (let y = Math.floor(h * 0.08); y < Math.floor(h * 0.92); y++) {
        for (let x = Math.floor(w * 0.12); x < Math.floor(w * 0.88); x++) {
          const i = (y * w + x) * 4;
          const r = src[i];
          const g = src[i + 1];
          const b = src[i + 2];
          if ((g > 150 || b > 160) && r < 100) {
            dst[i] = 248;
            dst[i + 1] = 72;
            dst[i + 2] = 72;
          }
        }
      }
    });
    registerCrispCanvas(scene, 'comp_server_rack_alert', rackAlert);
  }

  // 7. Cooling Unit: subtle pixel louver fan blade rotation inside circular grille
  const chiller = getSourceCanvas(scene, 'comp_cooling_unit');
  if (chiller) {
    const chillerF1 = cloneAndMutatePixels(chiller, (dst, w, h, src) => {
      const cx = w * 0.45;
      const cy = h * 0.52;
      const maxR = h * 0.34;
      for (let y = Math.floor(cy - maxR); y < Math.ceil(cy + maxR); y++) {
        for (let x = Math.floor(cx - maxR); x < Math.ceil(cx + maxR); x++) {
          if (x < 0 || x >= w || y < 0 || y >= h) continue;
          const dx = x - cx;
          const dy = y - cy;
          const dist = Math.hypot(dx, dy);
          if (dist < maxR * 0.82 && dist > maxR * 0.16) {
            // Rotate sample inside circular fan grille by 22 degrees
            const ang = Math.atan2(dy, dx) + 0.38;
            const sx = Math.round(cx + Math.cos(ang) * dist);
            const sy = Math.round(cy + Math.sin(ang) * dist);
            if (sx >= 0 && sx < w && sy >= 0 && sy < h) {
              const di = (y * w + x) * 4;
              const si = (sy * w + sx) * 4;
              dst[di] = src[si];
              dst[di + 1] = src[si + 1];
              dst[di + 2] = src[si + 2];
            }
          }
        }
      }
    });
    registerCrispCanvas(scene, 'comp_cooling_unit_f1', chillerF1);
  }

  // 8. Potted Plant: subtle 1-pixel frond sway on upper foliage
  const plant = getSourceCanvas(scene, 'comp_potted_plant');
  if (plant) {
    const plantSway = cloneAndMutatePixels(plant, (dst, w, h, src) => {
      const potTop = Math.floor(h * 0.66);
      for (let y = 1; y < potTop; y++) {
        const shift = y < h * 0.34 ? 2 : 1;
        for (let x = 0; x < w; x++) {
          const di = (y * w + x) * 4;
          const sx = x - shift;
          if (sx >= 0 && sx < w) {
            const si = (y * w + sx) * 4;
            dst[di] = src[si];
            dst[di + 1] = src[si + 1];
            dst[di + 2] = src[si + 2];
            dst[di + 3] = src[si + 3];
          } else {
            dst[di + 3] = 0;
          }
        }
      }
    });
    registerCrispCanvas(scene, 'comp_potted_plant_f1', plantSway);
  }
}
