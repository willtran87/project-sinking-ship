import Phaser from 'phaser';
import { LADDER_SHAFTS, LADDER_X } from '../core/ShipLayout';
import { MAX_ROOM_WATER, RoomState } from '../core/types';

export interface CompSpriteSpec {
  id: string;
  texKey: string;
  x: number;
  y: number;
  targetHeight?: number;
  targetWidth?: number;
  originX?: number;
  originY?: number;
  rotationRad?: number;
  alpha?: number;
  tint?: number;
}

export interface RoomInteriorCallbacks {
  drawCompSprite: (spec: CompSpriteSpec, used: Set<string>) => Phaser.GameObjects.Image;
  drawSoftLight: (
    id: string,
    x: number,
    y: number,
    diameter: number,
    tint: number,
    alpha: number,
    used: Set<string>,
  ) => Phaser.GameObjects.Image;
  drawLightSprite?: (
    id: string,
    texKey: string,
    x: number,
    y: number,
    w: number,
    h: number,
    tint: number,
    alpha: number,
    used: Set<string>,
  ) => Phaser.GameObjects.Image;
}

/**
 * Where things sit inside a compartment, as offsets from the room's left edge.
 * The ladder shaft is at a different spot in each column (east side of the west
 * rooms, dead centre of the middle rooms, west side of the east rooms), so the
 * furniture bays and the hazard slot are laid out around it.
 */
export interface RoomBays {
  /** Ladder offset inside the room, or null when no shaft passes through this room. */
  ladder: number | null;
  /** Big floor prop (console, boiler, rack...). */
  main: number;
  /** Smaller floor prop / wall feature. */
  second: number;
  lamp: number;
  porthole: number;
  /** Breach flange / AI demo bomb / loot crate slot. */
  crisis: number;
}

export function roomHasLadder(room: RoomState): boolean {
  return LADDER_SHAFTS.some(
    (s) => s.col === room.col && room.deck >= s.bottomDeck && room.deck <= s.topDeck,
  );
}

export function getRoomBays(room: RoomState): RoomBays {
  const ladder = roomHasLadder(room) ? LADDER_X[room.col] - room.x : null;
  const k = room.width / 248;
  const pick = (a: number, b: number, c: number): number =>
    Math.round((room.col === 0 ? a : room.col === 1 ? b : c) * k);
  return {
    ladder,
    main: pick(44, 44, 92),
    second: pick(122, 222, 216),
    lamp: pick(88, 150, 140),
    porthole: pick(160, 84, 196),
    crisis: pick(178, 178, 162),
  };
}

/**
 * Layered High-Resolution Pixel-Art Compartment Component Animator:
 * Populates each plain compartment shell with standalone pixel-art sprites
 * (portholes, cage lamps, espresso bar, helm console, ship's wheel, boiler, valve wheel,
 * server racks, chat wall, bilge pump, crate stack...) animated via discrete sprite states.
 * Every position derives from the room's own geometry via `getRoomBays`.
 */
export class RoomInteriorAnimator {
  private resolveTex(scene: Phaser.Scene, preferred: string, fallback: string): string {
    return scene.textures.exists(preferred) ? preferred : fallback;
  }

  private drawFloorShadow(
    rag: Phaser.GameObjects.Graphics,
    cx: number,
    floorY: number,
    width: number,
  ): void {
    const w = Math.round(width);
    const x = Math.round(cx - w * 0.5);
    const y = Math.round(floorY - 2);
    rag.fillStyle(0x060a14, 0.46);
    rag.fillRect(x, y, w, 3);
    rag.fillStyle(0x060a14, 0.24);
    rag.fillRect(x + 4, y - 1, Math.max(4, w - 8), 1);
  }

  /** Chunky outlined pipe run with flanges (bilge / engine plumbing). */
  private drawPipeRun(
    rag: Phaser.GameObjects.Graphics,
    x0: number,
    x1: number,
    y: number,
    body: number,
    shine: number,
  ): void {
    const left = Math.round(Math.min(x0, x1));
    const w = Math.round(Math.abs(x1 - x0));
    rag.fillStyle(0x070b16, 1);
    rag.fillRect(left, y - 1, w, 7);
    rag.fillStyle(body, 1);
    rag.fillRect(left, y, w, 5);
    rag.fillStyle(shine, 1);
    rag.fillRect(left, y + 1, w, 1);
    for (let fx = left + 14; fx < left + w - 6; fx += 38) {
      rag.fillStyle(0x070b16, 1);
      rag.fillRect(fx - 1, y - 3, 6, 11);
      rag.fillStyle(0x64748b, 1);
      rag.fillRect(fx, y - 2, 4, 9);
      rag.fillStyle(0xcbd5e1, 1);
      rag.fillRect(fx, y - 2, 4, 1);
    }
  }

  public renderRoomDetails(opts: {
    scene: Phaser.Scene;
    rag: Phaser.GameObjects.Graphics;
    room: RoomState;
    /** Left edge of the room in ship-local space. */
    rx: number;
    /** Top of the visible interior (deck-4 cabins start a little lower than the room box). */
    ry: number;
    /** Y of the walkable floor line. */
    floorY: number;
    t: number;
    drainTimer: number;
    /** Deck-4 cabins never flood: no alarm states. */
    floods: boolean;
    usedCompSprites: Set<string>;
    usedLights: Set<string>;
    cb: RoomInteriorCallbacks;
  }): void {
    const { scene, rag, room, rx, ry, floorY, t, drainTimer, floods, usedCompSprites, usedLights, cb } =
      opts;

    const bays = getRoomBays(room);
    const criticalFlood = floods && room.water >= 3;
    const submerged = floods && room.water >= MAX_ROOM_WATER;
    const compTint = submerged ? 0xe89aa8 : 0xffffff;
    const id = room.id;

    // Rooms whose wall is taken by a feature (chat wall, plumbing) skip the porthole.
    const hasPorthole =
      id !== 'comms' && id !== 'bilge' && id !== 'cargo' && id !== 'server' && id !== 'promenade';
    const lampOffset = id === 'comms' ? 196 : bays.lamp;

    // ---------- 1. Shared wall fixtures ----------
    if (hasPorthole) {
      const phFrame = Math.floor(t * 2.0 + rx * 0.01) % 3;
      const phTex =
        phFrame === 0
          ? 'comp_porthole'
          : this.resolveTex(scene, `comp_porthole_f${phFrame}`, 'comp_porthole');
      cb.drawCompSprite(
        {
          id: `porthole_${id}`,
          texKey: phTex,
          x: Math.round(rx + bays.porthole),
          y: Math.round(ry + 43),
          targetHeight: 34,
          originX: 0.5,
          originY: 0.5,
          tint: compTint,
        },
        usedCompSprites,
      );
      if (cb.drawLightSprite && scene.textures.exists('tex_godray')) {
        const ray = cb.drawLightSprite(
          `porthole_moonbeam_${id}`,
          'tex_godray',
          rx + bays.porthole + 8,
          ry + 49,
          32,
          58,
          0xbae6fd,
          submerged ? 0.04 : 0.075,
          usedLights,
        );
        ray.setOrigin(0.5, 0.14).setRotation(Phaser.Math.DegToRad(-24));
      }
    }

    // Bulkhead cage lamp + warm downward sconce cone
    const alertBlinkOn = criticalFlood && Math.floor(t * 5) % 2 === 0;
    const hasHazardFlicker = Boolean(room.crisis) && Math.floor(t * 9 + rx) % 7 === 0;
    const lampDimIdle = !floods && Math.floor(t * 1.4 + rx * 0.02) % 4 === 3;
    const lampTex = criticalFlood
      ? alertBlinkOn
        ? this.resolveTex(scene, 'comp_wall_lamp_alert', 'comp_wall_lamp')
        : this.resolveTex(scene, 'comp_wall_lamp_dim', 'comp_wall_lamp')
      : hasHazardFlicker || lampDimIdle
        ? this.resolveTex(scene, 'comp_wall_lamp_dim', 'comp_wall_lamp')
        : 'comp_wall_lamp';

    const lampX = Math.round(rx + lampOffset);
    const lampY = Math.round(ry + 33);
    cb.drawCompSprite(
      {
        id: `wall_lamp_${id}`,
        texKey: lampTex,
        x: lampX,
        y: lampY,
        targetHeight: 22,
        originX: 0.5,
        originY: 0.5,
      },
      usedCompSprites,
    );
    const lampTint = criticalFlood ? 0xf87171 : 0xfde68a;
    if (cb.drawLightSprite && scene.textures.exists('tex_sconce_cone')) {
      const cone = cb.drawLightSprite(
        `wall_lamp_cone_${id}`,
        'tex_sconce_cone',
        lampX,
        lampY + 2,
        60,
        70,
        lampTint,
        criticalFlood ? (alertBlinkOn ? 0.24 : 0.06) : hasHazardFlicker ? 0.09 : lampDimIdle ? 0.14 : 0.21,
        usedLights,
      );
      cone.setOrigin(0.5, 0.12);
    }
    cb.drawSoftLight(
      `wall_lamp_glow_${id}`,
      lampX,
      lampY,
      criticalFlood ? 66 : 56,
      lampTint,
      criticalFlood ? (alertBlinkOn ? 0.22 : 0.07) : hasHazardFlicker ? 0.08 : 0.16,
      usedLights,
    );

    // Small helpers so each room block stays short.
    const floorProp = (
      key: string,
      texKey: string,
      offset: number,
      height: number,
      shadowW: number,
      extra: Partial<CompSpriteSpec> = {},
    ): void => {
      this.drawFloorShadow(rag, rx + offset, floorY, shadowW);
      cb.drawCompSprite(
        {
          id: `${key}_${id}`,
          texKey,
          x: Math.round(rx + offset),
          y: Math.round(floorY),
          targetHeight: height,
          originX: 0.5,
          originY: 1.0,
          tint: compTint,
          ...extra,
        },
        usedCompSprites,
      );
    };
    const wallProp = (
      key: string,
      texKey: string,
      offset: number,
      yOff: number,
      width: number,
      extra: Partial<CompSpriteSpec> = {},
    ): void => {
      cb.drawCompSprite(
        {
          id: `${key}_${id}`,
          texKey,
          x: Math.round(rx + offset),
          y: Math.round(ry + yOff),
          targetWidth: width,
          originX: 0.5,
          originY: 0.5,
          tint: compTint,
          ...extra,
        },
        usedCompSprites,
      );
    };
    const steamCurl = (key: string, offset: number, baseYOff: number, rate: number, cycle: number): void => {
      const step = Math.floor(t * rate) % cycle;
      if (step >= 4) return;
      const tex = `tex_px_steam_${step}`;
      if (!scene.textures.exists(tex)) return;
      cb.drawCompSprite(
        {
          id: `${key}_${id}`,
          texKey: tex,
          x: Math.round(rx + offset),
          y: Math.round(floorY - baseYOff - step * 3),
          targetHeight: 18,
          originX: 0.5,
          originY: 0.5,
          alpha: 0.85 - step * 0.14,
        },
        usedCompSprites,
      );
    };
    const serverRackTex = (phase: number): string => {
      const ledStep = Math.floor(t * 3.4 + phase) % 4;
      if (criticalFlood) {
        return Math.floor(t * 5) % 2 === 0
          ? this.resolveTex(scene, 'comp_server_rack_alert', 'comp_server_rack')
          : 'comp_server_rack';
      }
      return ledStep === 0
        ? 'comp_server_rack'
        : this.resolveTex(scene, `comp_server_rack_f${ledStep}`, 'comp_server_rack');
    };

    // ---------- 2. Room-specific props ----------
    switch (id) {
      case 'recruiter_lounge': {
        // Espresso bar + steam, club chair, monstera
        floorProp('lounge_bar', 'comp_espresso_bar', bays.main + 4, 56, 84);
        steamCurl('lounge_steam', bays.main + 14, 47, 4.2, 5);
        floorProp('lounge_chair', 'comp_lounge_chair', bays.second, 40, 70);
        const swayOn = Math.floor(t * 1.3) % 3 === 1;
        floorProp(
          'lounge_plant',
          swayOn ? this.resolveTex(scene, 'comp_potted_plant_f1', 'comp_potted_plant') : 'comp_potted_plant',
          bays.crisis - 4,
          48,
          32,
        );
        break;
      }

      case 'bridge': {
        // Radar / chart console (4 CRT sweep frames) + brass-and-teak ship's wheel
        const radStep = Math.floor(t * 3.2) % 4;
        const conTex =
          radStep === 0
            ? 'comp_helm_console'
            : this.resolveTex(scene, `comp_helm_console_f${radStep}`, 'comp_helm_console');
        floorProp('bridge_console', conTex, bays.main + 18, 52, 96);
        cb.drawSoftLight(`bridge_radar_glow_${id}`, rx + bays.main - 4, floorY - 36, 46, 0x4ade80, 0.1, usedLights);

        const wheelStep = Math.round(Math.sin(Math.floor(t * 4) * 0.45) * 1);
        floorProp('bridge_wheel', 'comp_ships_wheel', bays.second - 22, 58, 40, {
          rotationRad: Phaser.Math.DegToRad(wheelStep * 2.2),
        });

        // Brass engine-order telegraph dial on the wall between them
        const dx = Math.round(rx + bays.crisis - 46);
        const dy = Math.round(ry + 40);
        rag.fillStyle(0x070b16, 1);
        rag.fillRect(dx - 8, dy - 8, 16, 16);
        rag.fillStyle(0xc59f54, 1);
        rag.fillRect(dx - 7, dy - 7, 14, 14);
        rag.fillStyle(0xf8fafc, 1);
        rag.fillRect(dx - 5, dy - 5, 10, 10);
        const hand = Math.floor(t * 0.7) % 3;
        rag.fillStyle(0xdc2626, 1);
        rag.fillRect(dx - 1 + (hand - 1) * 2, dy - 4, 2, 5);
        rag.fillStyle(0x070b16, 1);
        rag.fillRect(dx - 1, dy, 2, 2);
        break;
      }

      case 'promenade': {
        // Dual-monitor UI workstation + glass sprint Kanban board
        const deskStep = Math.floor(t * 2.6) % 3;
        const deskTex = criticalFlood
          ? this.resolveTex(scene, 'comp_ui_desk_alert', 'comp_ui_desk')
          : deskStep === 0
            ? 'comp_ui_desk'
            : this.resolveTex(scene, `comp_ui_desk_f${deskStep}`, 'comp_ui_desk');
        floorProp('prom_desk', deskTex, bays.main + 6, 60, 88);
        cb.drawSoftLight(
          `prom_desk_glow_${id}`,
          rx + bays.main,
          floorY - 42,
          56,
          criticalFlood ? 0xf87171 : 0x38bdf8,
          0.1,
          usedLights,
        );
        wallProp('prom_kanban', 'comp_kanban_board', bays.second + 14, 46, 54);
        break;
      }

      case 'lounge': {
        // AI Lounge: pitch chair, glowing demo screen, potted plant
        floorProp('ai_chair', 'comp_lounge_chair', bays.main + 4, 40, 70);
        const scr = Math.floor(t * 2.2) % 2;
        wallProp('ai_screen', this.resolveTex(scene, `tex_px_ai_screen_${scr}`, 'comp_kanban_board'), bays.second - 26, 44, 72);
        cb.drawSoftLight(
          `ai_screen_glow_${id}`,
          rx + bays.second - 28,
          ry + 44,
          78,
          criticalFlood ? 0xf87171 : 0xc084fc,
          0.12 + 0.04 * Math.abs(Math.sin(t * 2.6)),
          usedLights,
        );
        const swayOn = Math.floor(t * 1.3 + 1) % 3 === 1;
        floorProp(
          'ai_plant',
          swayOn ? this.resolveTex(scene, 'comp_potted_plant_f1', 'comp_potted_plant') : 'comp_potted_plant',
          bays.second + 6,
          46,
          30,
        );
        break;
      }

      case 'comms': {
        // Wall of chat-client monitors, patch-panel desk, drooping cable runs
        const scr = Math.floor(t * 1.8) % 2;
        const wallX = bays.main + 18;
        wallProp('comms_screens', this.resolveTex(scene, `tex_px_comms_screens_${scr}`, 'comp_kanban_board'), wallX, 42, 96);
        cb.drawSoftLight(
          `comms_glow_${id}`,
          rx + wallX,
          ry + 46,
          104,
          criticalFlood ? 0xf87171 : 0xa78bfa,
          0.1 + 0.03 * Math.abs(Math.sin(t * 3.1)),
          usedLights,
        );
        floorProp('comms_desk', this.resolveTex(scene, 'tex_px_comms_desk', 'comp_ui_desk'), bays.second - 4, 48, 64);

        // Cables sag from the monitor rail down to the patch panel (stepped pixel catenaries)
        const cableCols = [0xf43f5e, 0x38bdf8, 0xfbbf24];
        const startX = rx + wallX + 40;
        const endX = rx + bays.second - 18;
        const startY = ry + 30;
        const endY = floorY - 30;
        for (let c = 0; c < cableCols.length; c++) {
          const sag = 10 + c * 6;
          const steps = 12;
          for (let s = 0; s <= steps; s++) {
            const u = s / steps;
            const px = startX + (endX - startX) * u;
            const py = startY + (endY - startY) * u + Math.sin(u * Math.PI) * sag + c * 2;
            rag.fillStyle(0x070b16, 0.9);
            rag.fillRect(Math.round(px) - 1, Math.round(py) - 1, 4, 4);
            rag.fillStyle(cableCols[c], 1);
            rag.fillRect(Math.round(px), Math.round(py), 2, 2);
          }
        }
        break;
      }

      case 'server': {
        // Cold aisle: two blinking 19" cabinets
        floorProp('srv_rack_a', serverRackTex(0), bays.main, 66, 78);
        floorProp('srv_rack_b', serverRackTex(2), bays.second + 4, 60, 70);
        cb.drawSoftLight(
          `srv_glow_${id}`,
          rx + (bays.main + bays.second) * 0.5,
          floorY - 36,
          110,
          criticalFlood ? 0xf87171 : 0x38bdf8,
          0.1,
          usedLights,
        );
        // Overhead cable tray
        rag.fillStyle(0x070b16, 1);
        rag.fillRect(Math.round(rx + 8), Math.round(ry + 21), Math.round(bays.second + 40), 5);
        rag.fillStyle(0x334155, 1);
        rag.fillRect(Math.round(rx + 9), Math.round(ry + 22), Math.round(bays.second + 38), 3);
        for (let cx = rx + 14; cx < rx + bays.second + 40; cx += 9) {
          rag.fillStyle(Math.floor((cx - rx) / 9) % 3 === 0 ? 0x38bdf8 : 0xfbbf24, 0.9);
          rag.fillRect(Math.round(cx), Math.round(ry + 23), 4, 1);
        }
        break;
      }

      case 'galley': {
        // Espresso machine + steam, wall shelf of mugs and beans
        floorProp('galley_bar', 'comp_espresso_bar', bays.main + 6, 56, 84);
        if (!criticalFlood) steamCurl('galley_steam', bays.main + 16, 47, 5.0, 5);
        wallProp('galley_shelf', this.resolveTex(scene, 'tex_px_galley_shelf', 'comp_kanban_board'), bays.second - 20, 46, 80);
        cb.drawSoftLight(`galley_glow_${id}`, rx + bays.main + 10, floorY - 30, 60, 0xfbbf24, 0.1, usedLights);
        break;
      }

      case 'platform': {
        // Core platform: GPU cabinet + industrial air chiller
        floorProp('plat_rack', serverRackTex(1), bays.main, 60, 70);
        cb.drawSoftLight(
          `plat_rack_glow_${id}`,
          rx + bays.main,
          floorY - 34,
          54,
          criticalFlood ? 0xf87171 : 0x38bdf8,
          0.09,
          usedLights,
        );
        const fanBeat = Math.floor(t * (criticalFlood ? 3 : 9)) % 2;
        floorProp(
          'plat_chiller',
          fanBeat === 1 ? this.resolveTex(scene, 'comp_cooling_unit_f1', 'comp_cooling_unit') : 'comp_cooling_unit',
          bays.second,
          44,
          56,
        );
        break;
      }

      case 'infra': {
        // Riveted steam boiler (3-frame firebox) + standpipe with red valve wheel
        const fireStep = Math.floor(t * 3.6) % 3;
        const boilerTex =
          fireStep === 0
            ? 'comp_steam_boiler'
            : this.resolveTex(scene, `comp_steam_boiler_f${fireStep}`, 'comp_steam_boiler');
        floorProp('infra_boiler', boilerTex, bays.main + 2, 66, 82);
        cb.drawSoftLight(
          `infra_firebox_glow_${id}`,
          rx + bays.main + 6,
          floorY - 18,
          52,
          0xf59e0b,
          fireStep === 1 ? 0.16 : 0.1,
          usedLights,
        );
        if (room.water < 3) steamCurl('infra_steam', bays.main + 10, 70, 4.5, 7);

        if (scene.textures.exists('tex_px_valve_mount')) {
          floorProp('infra_valve_pipe', 'tex_px_valve_mount', bays.second + 4, 52, 30);
        }
        const valveDeg =
          drainTimer > 0
            ? Math.floor(t * 16) * 22.5
            : Math.round(Math.sin(Math.floor(t * 3) * 0.55)) * 8;
        cb.drawCompSprite(
          {
            id: `infra_valve_wheel_${id}`,
            texKey: 'comp_valve_wheel',
            x: Math.round(rx + bays.second + 4),
            y: Math.round(floorY - 37),
            targetHeight: 36,
            originX: 0.5,
            originY: 0.5,
            rotationRad: Phaser.Math.DegToRad(valveDeg),
            tint: compTint,
          },
          usedCompSprites,
        );
        break;
      }

      case 'bilge': {
        // Overhead copper main + green standpipe feeding the centrifugal pump
        const pipeY = Math.round(ry + 26);
        this.drawPipeRun(rag, rx + 10, rx + room.width - 10, pipeY, 0xb45309, 0xfbbf24);
        const riserX = Math.round(rx + bays.main - 12);
        rag.fillStyle(0x070b16, 1);
        rag.fillRect(riserX - 1, pipeY + 5, 8, Math.max(4, floorY - 58 - pipeY));
        rag.fillStyle(0xb45309, 1);
        rag.fillRect(riserX, pipeY + 5, 6, Math.max(4, floorY - 58 - pipeY));
        rag.fillStyle(0xfbbf24, 1);
        rag.fillRect(riserX + 1, pipeY + 5, 1, Math.max(4, floorY - 58 - pipeY));

        // Pump runs faster while the room is actively draining
        const pumpRate = drainTimer > 0 ? 14 : room.water >= 1 ? 7 : 3;
        const pumpFrame = Math.floor(t * pumpRate) % 2;
        floorProp('bilge_pump', this.resolveTex(scene, `tex_px_bilge_pump_${pumpFrame}`, 'comp_steam_boiler'), bays.main + 6, 64, 78);
        cb.drawSoftLight(`bilge_pump_glow_${id}`, rx + bays.main + 14, floorY - 30, 58, 0x4ade80, 0.08, usedLights);

        // Outflow valve wheel on the main (spins when someone runs the pump)
        const valveDeg =
          drainTimer > 0
            ? Math.floor(t * 16) * 22.5
            : Math.round(Math.sin(Math.floor(t * 3) * 0.55)) * 8;
        cb.drawCompSprite(
          {
            id: `bilge_valve_${id}`,
            texKey: 'comp_valve_wheel',
            x: Math.round(rx + bays.second - 4),
            y: pipeY + 3,
            targetHeight: 30,
            originX: 0.5,
            originY: 0.5,
            rotationRad: Phaser.Math.DegToRad(valveDeg),
            tint: compTint,
          },
          usedCompSprites,
        );
        // Slow drip from a weeping flange
        const drip = (t * 0.9 + 0.3) % 1;
        rag.fillStyle(0x7dd3fc, 0.9 * (1 - drip));
        rag.fillRect(Math.round(rx + bays.crisis - 30), Math.round(pipeY + 8 + drip * (floorY - pipeY - 14)), 2, 3);
        break;
      }

      case 'cargo': {
        // Strapped crate stack, loose crate, overhead hoist hook on a chain
        floorProp('cargo_stack', this.resolveTex(scene, 'tex_px_cargo_crates', 'comp_loot_crate'), bays.main - 26, 68, 88);
        if (scene.textures.exists('comp_loot_crate')) {
          floorProp('cargo_loose', 'comp_loot_crate', bays.second + 8, 30, 36, {
            tint: submerged ? 0xe89aa8 : 0xb8a58a,
          });
        }
        const hookX = Math.round(rx + bays.crisis + 28);
        const swing = Math.round(Math.sin(t * 1.3) * 2);
        const chainLen = 24;
        for (let cy = 0; cy < chainLen; cy += 4) {
          rag.fillStyle(cy % 8 === 0 ? 0x94a3b8 : 0x475569, 1);
          rag.fillRect(hookX + Math.round((swing * cy) / chainLen), Math.round(ry + 21 + cy), 2, 3);
        }
        const hx = hookX + swing;
        const hy = Math.round(ry + 21 + chainLen);
        rag.fillStyle(0x070b16, 1);
        rag.fillRect(hx - 3, hy - 1, 8, 9);
        rag.fillStyle(0xfbbf24, 1);
        rag.fillRect(hx - 2, hy, 6, 2);
        rag.fillRect(hx + 2, hy + 2, 2, 5);
        rag.fillRect(hx - 2, hy + 5, 4, 2);
        break;
      }

      default: {
        // Unknown room id (future layouts): generic machinery so the bay is never empty.
        floorProp('generic_rack', serverRackTex(0), bays.main, 60, 70);
        break;
      }
    }
  }
}
