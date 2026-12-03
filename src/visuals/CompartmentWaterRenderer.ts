import Phaser from 'phaser';
import { MAX_ROOM_WATER, RoomState } from '../core/types';

export type LightDrawCallback = (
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

/**
 * Modular Painterly Pixel-Art Compartment Floodwater, Cohesive Breach Stream,
 * Inter-Deck Waterfall Cascade, and Buoyant Debris Renderer.
 * Uses soft, sculpted pixel-clustered wave crests and foam cushions (zero thin wireframe
 * ellipses and zero stair-stepped rotated 1px lines).
 */
export class CompartmentWaterRenderer {
  public readonly root: Phaser.GameObjects.Container;
  private tileLayer: Phaser.GameObjects.Container;
  private detailGraphics: Phaser.GameObjects.Graphics;

  private bodyPool: Map<string, Phaser.GameObjects.TileSprite> = new Map();
  private causticPool: Map<string, Phaser.GameObjects.TileSprite> = new Map();
  private chutePool: Map<string, Phaser.GameObjects.TileSprite> = new Map();
  private usedBodies = new Set<string>();
  private usedCaustics = new Set<string>();
  private usedChutes = new Set<string>();

  constructor(private scene: Phaser.Scene) {
    this.root = scene.add.container(0, 0);
    this.tileLayer = scene.add.container(0, 0);
    this.detailGraphics = scene.add.graphics();
    this.root.add([this.tileLayer, this.detailGraphics]);
  }

  public clearPools(): void {
    for (const b of this.bodyPool.values()) b.destroy();
    this.bodyPool.clear();
    for (const cs of this.causticPool.values()) cs.destroy();
    this.causticPool.clear();
    for (const ch of this.chutePool.values()) ch.destroy();
    this.chutePool.clear();
    this.detailGraphics.clear();
  }

  public beginFrame(): void {
    this.detailGraphics.clear();
    this.usedBodies.clear();
    this.usedCaustics.clear();
    this.usedChutes.clear();
  }

  public endFrame(): void {
    for (const [k, ts] of this.bodyPool.entries()) {
      if (!this.usedBodies.has(k)) ts.setVisible(false);
    }
    for (const [k, cs] of this.causticPool.entries()) {
      if (!this.usedCaustics.has(k)) cs.setVisible(false);
    }
    for (const [k, ts] of this.chutePool.entries()) {
      if (!this.usedChutes.has(k)) ts.setVisible(false);
    }
  }

  public renderRoomWater(opts: {
    room: RoomState;
    rx: number;
    ry: number;
    visWater: number;
    shipTiltDeg: number;
    drainTimer: number;
    t: number;
    drawLightSprite: LightDrawCallback;
    usedLights: Set<string>;
  }): { waterTop: number; waterBot: number; fillH: number } {
    const {
      room,
      rx,
      ry,
      visWater,
      shipTiltDeg,
      drainTimer,
      t,
      drawLightSprite,
      usedLights,
    } = opts;

    const wg = this.detailGraphics;
    const waterBot = ry + room.height - 5;
    const fillH =
      visWater > 0.05
        ? Math.min(room.height - 8, (visWater / MAX_ROOM_WATER) * (room.height - 14))
        : 0;
    const waterTop = waterBot - fillH;

    if (visWater > 0.05) {
      const innerW = room.width - 6;
      const bodyH = Math.max(2, fillH - 2);

      // 1. Painterly Translucent Emerald-Teal & Cerulean Water Body
      this.usedBodies.add(room.id);
      let bodyTs = this.bodyPool.get(room.id);
      if (!bodyTs) {
        bodyTs = this.scene.add
          .tileSprite(rx + 3, waterTop + 2, innerW, bodyH, 'tex_hd_room_water_body')
          .setOrigin(0, 0);
        this.tileLayer.add(bodyTs);
        this.bodyPool.set(room.id, bodyTs);
      }
      const submergedTint = room.water >= MAX_ROOM_WATER ? 0xffd6e0 : 0xffffff;
      bodyTs
        .setPosition(rx + 3, waterTop + 2)
        .setSize(innerW, bodyH)
        .setTint(submergedTint)
        .setAlpha(0.8)
        .setVisible(true);
      bodyTs.tilePositionX = Math.round(t * 12 + rx * 0.25);
      bodyTs.tilePositionY = Math.round(-t * 5);

      // 1b. Shimmering Underwater Caustic Web Projected Across Flooded Wall & Submerged Props!
      if (visWater >= 0.35 && this.scene.textures.exists('tex_water_caustics')) {
        this.usedCaustics.add(room.id);
        const causticH = Math.min(room.height - 16, Math.round(fillH + 26));
        const causticTopY = Math.max(ry + 16, waterBot - causticH);
        let cTs = this.causticPool.get(room.id);
        if (!cTs) {
          cTs = this.scene.add
            .tileSprite(rx + 4, causticTopY, innerW - 2, causticH, 'tex_water_caustics')
            .setOrigin(0, 0)
            .setBlendMode(Phaser.BlendModes.ADD);
          this.tileLayer.add(cTs);
          this.causticPool.set(room.id, cTs);
        }
        cTs
          .setPosition(rx + 4, causticTopY)
          .setSize(innerW - 2, causticH)
          .setTileScale(0.52, 0.52)
          .setAlpha(Math.min(0.58, 0.24 + visWater * 0.09))
          .setVisible(true);
        cTs.tilePositionX = Math.round(-t * 14 + rx * 0.4);
        cTs.tilePositionY = Math.round(Math.sin(t * 1.4) * 10);
      }

      // 2. Smooth Organic Multi-Tone Pixel Wave Crest (4px gentle curves harmonized with sapphire-cerulean sea!)
      const sloshSlope = -shipTiltDeg * 0.2;
      const stepW = 4;
      for (let wx = rx + 3; wx < rx + room.width - 3; wx += stepW) {
        const segW = Math.min(stepW, rx + room.width - 3 - wx);
        const relCenter = (wx - (rx + room.width * 0.5)) / (room.width * 0.5);
        const swell =
          Math.sin(wx * 0.032 - t * 2.9) * 1.9 + Math.cos(wx * 0.064 + t * 1.9) * 1.0;
        const crestY = Math.round(waterTop + relCenter * sloshSlope + swell);
        const isCrestPeak = swell < -0.65;

        // Deep cerulean subsurface wave lip
        wg.fillStyle(0x0284c7, 0.76);
        wg.fillRect(wx, crestY + 2, segW, Math.min(6, Math.max(2, waterBot - (crestY + 2))));
        // Bright sky-blue wave shoulder
        wg.fillStyle(0x38bdf8, 0.84);
        wg.fillRect(wx, crestY, segW, 3);
        // Creamy seafoam pillow along natural wave peaks
        if (isCrestPeak) {
          wg.fillStyle(0xf0f9ff, 0.92);
          wg.fillRect(wx, crestY - 1, segW, 3);
        } else if (swell < 0.65) {
          wg.fillStyle(0xbae6fd, 0.8);
          wg.fillRect(wx, crestY, segW, 2);
        }
      }

      // 3. Buoyant Floating Pixel Office Props Bobbing on the Surface
      if (visWater >= 0.85) {
        this.drawFloatingPixelDebris(wg, room, rx, waterTop, t);
      }

      // 4. Soft Upward Subsurface Glow
      drawLightSprite(
        `water_glow_${room.id}`,
        'tex_glow_soft',
        rx + room.width * 0.5,
        waterTop + 4,
        room.width * 0.85,
        Math.max(42, fillH * 1.25),
        room.water >= MAX_ROOM_WATER ? 0xf43f5e : 0x22d3ee,
        Math.min(0.2, 0.06 + visWater * 0.038),
        usedLights,
      );
    }

    // 5. Active Inter-Deck Waterfall Cascade Pouring From Ceiling Grate
    if (drainTimer > 0.02) {
      const chuteKey = `chute_${room.id}`;
      this.usedChutes.add(chuteKey);
      const chuteX = rx + room.width * 0.44;
      const chuteTopY = ry + 3;
      const chuteBotY = visWater > 0.05 ? waterTop + 2 : waterBot;
      const chuteH = Math.max(16, chuteBotY - chuteTopY);
      let chuteTs = this.chutePool.get(chuteKey);
      if (!chuteTs) {
        chuteTs = this.scene.add
          .tileSprite(chuteX, chuteTopY, 26, chuteH, 'tex_hd_waterfall_chute')
          .setOrigin(0.5, 0);
        this.tileLayer.add(chuteTs);
        this.chutePool.set(chuteKey, chuteTs);
      }
      const fade = Math.min(1, drainTimer * 3.2);
      chuteTs
        .setPosition(chuteX, chuteTopY)
        .setSize(26, chuteH)
        .setAlpha(0.9 * fade)
        .setVisible(true);
      chuteTs.tilePositionY = -Math.round(t * 185);

      // Soft multi-pillow pixel seafoam cushion at waterfall base
      for (let f = -2; f <= 2; f++) {
        const bob = Math.round(Math.sin(t * 16 + f * 1.5) * 2);
        const pw = f === 0 ? 10 : 7;
        wg.fillStyle(0x67e8f9, 0.78 * fade);
        wg.fillRect(Math.round(chuteX + f * 6 - pw * 0.5), Math.round(chuteBotY - 2 + bob), pw, 5);
        wg.fillStyle(0xf0fdfa, 0.92 * fade);
        wg.fillRect(Math.round(chuteX + f * 6 - pw * 0.5 + 1), Math.round(chuteBotY - 4 + bob), pw - 2, 3);
      }
    }

    return { waterTop, waterBot, fillH };
  }

  public renderBreachWaterJet(opts: {
    cx: number;
    cy: number;
    visWater: number;
    waterTop: number;
    waterBot: number;
    t: number;
  }): void {
    const { cx, cy, visWater, waterTop, waterBot, t } = opts;
    const wg = this.detailGraphics;
    const jetTargetY = visWater > 0.05 ? Math.max(cy + 4, waterTop) : waterBot - 2;
    const dropSpanY = Math.max(12, jetTargetY - (cy - 4));

    // Cohesive, continuous tapered pixel-art water stream (NOT disconnected flying dots!)
    const segments = 12;
    for (let s = 0; s < segments; s++) {
      const u = s / segments;
      const wobble = Math.sin(t * 14 - u * 5) * 1.2 * u;
      const sx = Math.round(cx + 5 + u * 22 + wobble);
      const sy = Math.round(cy - 4 + u * u * dropSpanY);
      const nextU = (s + 1) / segments;
      const nextY = Math.round(cy - 4 + nextU * nextU * dropSpanY);
      const segH = Math.max(4, nextY - sy + 2);
      const streamW = Math.round(4 + u * 4);

      wg.fillStyle(0x0891b2, 0.78);
      wg.fillRect(sx - 1, sy, streamW + 2, segH);
      wg.fillStyle(0x22d3ee, 0.9);
      wg.fillRect(sx, sy, streamW, segH);
      if ((s + Math.floor(t * 16)) % 3 !== 0) {
        wg.fillStyle(0xf0fdfa, 0.92);
        wg.fillRect(sx + 1, sy, Math.max(2, streamW - 2), Math.max(2, segH - 1));
      }
    }

    // Sculpted pixel-clustered seafoam cushion where the stream plunges into the water (zero wireframe ovals!)
    const impactX = Math.round(cx + 27);
    const impactY = Math.round(jetTargetY);
    const pulse = Math.round(Math.sin(t * 12) * 2);
    wg.fillStyle(0x22d3ee, 0.78);
    wg.fillRect(impactX - 11 - pulse, impactY - 1, 22 + pulse * 2, 5);
    wg.fillStyle(0xa5f3fc, 0.9);
    wg.fillRect(impactX - 8, impactY - 3, 16, 5);
    wg.fillStyle(0xf0fdfa, 0.96);
    wg.fillRect(impactX - 5 + (pulse >> 1), impactY - 5, 10, 4);
  }

  public renderWadingRipple(
    mx: number,
    room: RoomState,
    visWater: number,
    t: number,
    mIdx: number,
    /** Top of the room in the caller's (ship-local) space. */
    ry: number,
  ): void {
    const wg = this.detailGraphics;
    const wFillH = Math.min(
      room.height - 8,
      (visWater / MAX_ROOM_WATER) * (room.height - 14),
    );
    const surfY = Math.round(ry + room.height - 5 - wFillH);

    // Soft pixel-clustered parted seafoam wakes on left & right of wading legs (zero wireframe ellipses!)
    const cyc = (t * 2.2 + mIdx * 0.37) % 1;
    const spread = Math.round(8 + cyc * 11);
    const alpha = (1 - cyc) * 0.85;
    const wLen = Math.max(3, Math.round(7 - cyc * 4));

    wg.fillStyle(0x22d3ee, alpha * 0.75);
    wg.fillRect(Math.round(mx - spread - wLen), surfY, wLen + 2, 3);
    wg.fillRect(Math.round(mx + spread - 2), surfY, wLen + 2, 3);

    wg.fillStyle(0xe0f2fe, alpha);
    wg.fillRect(Math.round(mx - spread - wLen + 1), surfY - 1, wLen, 2);
    wg.fillRect(Math.round(mx + spread - 1), surfY - 1, wLen, 2);
  }

  private drawFloatingPixelDebris(
    wg: Phaser.GameObjects.Graphics,
    room: RoomState,
    rx: number,
    waterTop: number,
    t: number,
  ): void {
    const drift1 = Math.sin(t * 1.3 + rx * 0.03) * 14;
    const bob1 = Math.round(Math.sin(t * 3.4 + rx * 0.05) * 1.5);
    const x1 = Math.round(rx + room.width * 0.22 + drift1);
    const y1 = Math.round(waterTop - 4 + bob1);

    if (room.col === 0) {
      wg.fillStyle(0x070b16, 0.95);
      wg.fillRect(x1 - 4, y1 - 3, 9, 7);
      wg.fillStyle(0xfacc15, 1);
      wg.fillRect(x1 - 3, y1, 7, 3);
      wg.fillRect(x1 - 1, y1 - 2, 4, 3);
      wg.fillStyle(0xf97316, 1);
      wg.fillRect(x1 + 3, y1 - 1, 2, 2);
    } else {
      wg.fillStyle(0x070b16, 0.95);
      wg.fillRect(x1 - 3, y1 - 3, 7, 7);
      wg.fillStyle(0xf8fafc, 1);
      wg.fillRect(x1 - 2, y1 - 2, 5, 5);
      wg.fillStyle(0xb45309, 1);
      wg.fillRect(x1 - 2, y1, 5, 2);
    }

    if (room.water >= 2) {
      const drift2 = Math.cos(t * 1.05 + rx * 0.04) * 16;
      const bob2 = Math.round(Math.cos(t * 3.2 + rx * 0.07) * 1.5);
      const x2 = Math.round(rx + room.width * 0.56 + drift2);
      const y2 = Math.round(waterTop - 1 + bob2);
      wg.fillStyle(0x070b16, 0.9);
      wg.fillRect(x2 - 4, y2 - 1, 9, 4);
      wg.fillStyle(room.deck === 3 ? 0xf472b6 : 0xfef08a, 0.96);
      wg.fillRect(x2 - 3, y2, 7, 2);
    }
  }
}
