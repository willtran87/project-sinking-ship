import Phaser from 'phaser';
import {
  ALL_MANAGER_IDS,
  DECK_CARD_CATALOG,
  LOOT_ITEM_CATALOG,
  RIVAL_PROFILES,
  ROOM_SYSTEM_CATALOG,
} from '../content/satire';
import { GameSimulation, PathResult, ReachableRoom } from '../core/GameSimulation';
import {
  DOOR_X,
  LADDER_SHAFTS,
  LADDER_X,
  ROOM_EDGES,
  SHIP_LEFT_X,
  SHIP_RIGHT_X,
} from '../core/ShipLayout';
import {
  DeckCardId,
  MAX_ROOM_WATER,
  ManagerId,
  PerkId,
  RoomState,
  RoomTargetPreview,
  SimAnimEvent,
} from '../core/types';
import { buildProceduralArtAssets } from '../ui/PixelArtTextures';
import type {
  GameSpeedPreset,
  HoverInspectPayload,
  HudToSceneActions,
  RoomQuickMenuPayload,
  SceneToHudHooks,
  TurnBannerState,
  TurnLogLine,
  WorldHudAnchorsPayload,
} from '../ui/HudContracts';
import { sfx } from '../ui/SoundFX';
import { CompartmentWaterRenderer } from '../visuals/CompartmentWaterRenderer';
import { ParallaxOceanStage } from '../visuals/ParallaxOceanStage';
import { registerPixelWaterTextures } from '../visuals/PixelWaterTextures';
import {
  CompSpriteSpec,
  RoomInteriorAnimator,
  getRoomBays,
  roomHasLadder,
} from '../visuals/RoomInteriorAnimator';
import {
  preloadShipCompartmentProps,
  registerShipCompartmentAssets,
} from '../visuals/ShipCompartmentComponents';

interface PixelParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  gravity: number;
  size: number;
  color: number;
  coreColor?: number;
  alpha: number;
  life: number;
  maxLife: number;
}

interface ShockwaveRing {
  x: number;
  y: number;
  startR: number;
  endR: number;
  color: number;
  life: number;
  maxLife: number;
}

interface FloatingPopText {
  x: number;
  y: number;
  life: number;
  maxLife: number;
  obj: Phaser.GameObjects.Text;
}

interface FunnelSteamPuff {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  img: Phaser.GameObjects.Image;
}

interface FlyingArcToken {
  startX: number;
  startY: number;
  ctrlX: number;
  ctrlY: number;
  endX: number;
  endY: number;
  progress: number;
  duration: number;
  kind: 'cash' | 'mult' | 'stamp' | 'water_drop';
  relicPing?: PerkId;
  container: Phaser.GameObjects.Container;
}

interface VisualActorPos {
  deck: number;
  x: number;
  walking: boolean;
  climbing: boolean;
  swingTimer: number;
  actionDuration: number;
  actionKind: string;
  landSquashTimer: number;
  breathPhase: number;
  blinkTimer: number;
  nextBlinkIn: number;
  queuedDoubleBlink: boolean;
  fidgetTimer: number;
  fidgetSparked: boolean;
  nextFidgetIn: number;
  stepFxAccum: number;
  sweatAccum: number;
}

interface ActiveMoveTween {
  actorId: ManagerId;
  waypoints: Array<{ deck: number; x: number }>;
  segIdx: number;
  segProgress: number;
  fromDeck: number;
  fromX: number;
  startDelay: number;
}

/** Ship-local space is centred on this world point (room coords minus these). */
const SHIP_ORIGIN_X = 500;
const SHIP_ORIGIN_Y = 330;
/** Characters are drawn at ~0.8x of the old two-column scale so they fit the 116 px decks. */
const MANAGER_HEIGHT_PX = 68;
const MANAGER_HEIGHT_TALL_PX = 71;
/** Target length of one rival turn at 1x speed, in seconds. */
const RIVAL_TURN_SECONDS = 1.5;
const END_TURN_CONFIRM_MS = 4000;
const SPEED_STORAGE_KEY = 'ss_synergy_game_speed_v2';
const COL_GOLD = 0xfde047;
const COL_CYAN = 0x22d3ee;

const WALK_SEQ = ['0', 'pass', '1', 'pass'] as const;
const IDLE_BREATHE_SEQ = [
  '0',
  'breathe_1',
  'breathe_2',
  'breathe_1',
  '0',
  'breathe_3',
] as const;

const CATEGORY_COLORS: Record<'fix' | 'hype' | 'network' | 'sabotage', number> = {
  fix: 0x34d399,
  hype: 0xfde047,
  network: 0x38bdf8,
  sabotage: 0xc084fc,
};

export type { GameSpeedPreset } from '../ui/HudContracts';

export class ShipPlayScene extends Phaser.Scene implements SceneToHudHooks, HudToSceneActions {
  public sim!: GameSimulation;
  public gameSpeed: GameSpeedPreset = 1;
  public fastMode = false;
  public beautifyFx = false;
  public inputEnabled = true;
  public hoveredRivalId: ManagerId | null = null;
  public hoveredMoveGauge = false;
  public selectedHandUid: string | null = null;
  public hoveredHandUid: string | null = null;
  public draggingHandUid: string | null = null;

  // ---- SceneToHudHooks (see ui/HudContracts.ts) ----
  public onHudSync: ((sim: GameSimulation, isAnimating: boolean) => void) | null = null;
  public onHoverInspect: ((info: HoverInspectPayload | null) => void) | null = null;
  public onRoomQuickMenu: ((payload: RoomQuickMenuPayload | null) => void) | null = null;
  public onWorldAnchorsSync: ((payload: WorldHudAnchorsPayload) => void) | null = null;
  public onTurnBanner: ((state: TurnBannerState) => void) | null = null;
  public onTurnLogLine: ((line: TurnLogLine | null) => void) | null = null;
  public onRivalPlaybackChange: ((active: boolean) => void) | null = null;
  public onEndTurnWarning: ((info: { apLeft: number; mpLeft: number } | null) => void) | null = null;

  // ---- Other scene -> app hooks ----
  public onMatchFinished?: (sim: GameSimulation) => void;
  public onOfferPulse?: (kind: 'cash' | 'mult' | 'stamp', relicPing?: PerkId) => void;
  public onHelipadShowdown?: (
    winnerId: ManagerId,
    compK: number,
    offerTitle: string,
    outbidLosers: ManagerId[],
  ) => void;

  private oceanStage!: ParallaxOceanStage;
  private waterRenderer!: CompartmentWaterRenderer;
  private roomInteriorAnimator = new RoomInteriorAnimator();

  private shipContainer!: Phaser.GameObjects.Container;
  private hullUnderGraphics!: Phaser.GameObjects.Graphics;
  private exteriorShellLayer!: Phaser.GameObjects.Container;
  private roomBgLayer!: Phaser.GameObjects.Container;
  private roomAnimGraphics!: Phaser.GameObjects.Graphics;
  private roomCompLayer!: Phaser.GameObjects.Container;
  private ladderLayer!: Phaser.GameObjects.Container;
  private propLayer!: Phaser.GameObjects.Container;
  private charLayer!: Phaser.GameObjects.Container;
  private fxGraphics!: Phaser.GameObjects.Graphics;
  private tacticalOverlayGraphics!: Phaser.GameObjects.Graphics;
  private lightLayer!: Phaser.GameObjects.Container;
  private labelLayer!: Phaser.GameObjects.Container;
  private chipLayer!: Phaser.GameObjects.Container;

  private exteriorImgs: Record<string, Phaser.GameObjects.Image> = {};
  private smokeLayer!: Phaser.GameObjects.Container;
  private funnelPuffs: FunnelSteamPuff[] = [];
  private funnelPuffAccum = 0;
  private keelTile!: Phaser.GameObjects.TileSprite;
  /** One brass ladder tile per shaft in LADDER_SHAFTS (same order). */
  private ladderTiles: Phaser.GameObjects.TileSprite[] = [];
  private girderPool: Map<string, Phaser.GameObjects.TileSprite> = new Map();
  private pillarPool: Map<string, Phaser.GameObjects.TileSprite> = new Map();
  private roomBgPool: Map<string, Phaser.GameObjects.Image> = new Map();
  private compSpritePool: Map<string, Phaser.GameObjects.Image> = new Map();
  private propPool: Map<string, Phaser.GameObjects.Image> = new Map();
  private spritePool: Map<string, Phaser.GameObjects.Image> = new Map();
  private lightPool: Map<string, Phaser.GameObjects.Image> = new Map();
  private labelPool: Map<string, Phaser.GameObjects.Text> = new Map();

  private visualActors: Map<ManagerId, VisualActorPos> = new Map();
  private visualWater: Map<string, number> = new Map();
  private roomScanTimers: Map<string, number> = new Map();
  private roomDrainTimers: Map<string, number> = new Map();
  private visualTiltDeg = 0;
  private lastXMap: Map<string, number> = new Map();
  private facingLeftMap: Map<string, boolean> = new Map();

  private animQueue: SimAnimEvent[] = [];
  private activeMoves: ActiveMoveTween[] = [];
  private beatWaitTimer = 0;

  private hoveredShipPoint: { shipX: number; shipY: number; room: RoomState | null } | null = null;
  private lastInspectKey = '';

  private particles: PixelParticle[] = [];
  private shockwaves: ShockwaveRing[] = [];
  private popTexts: FloatingPopText[] = [];
  private arcTokens: FlyingArcToken[] = [];

  private keys!: Record<string, Phaser.Input.Keyboard.Key>;
  private matchEndedDispatched = false;
  private lastChopperPhase = 'idle';
  private ambientEmitterAccum = 0;
  private cashComboCounter = 0;

  // ---- Turn playback (rival turns + ship phase) ----
  /** True from End Turn until the player's next turn_start has played (or the match ended). */
  private rivalPlaybackActive = false;
  /** Rival whose turn is being played back right now (spotlight ring + camera follow). */
  private playbackActorId: ManagerId | null = null;
  /** >1 squeezes a busy rival turn into RIVAL_TURN_SECONDS. */
  private turnTimeScale = 1;
  /** Water levels shown while rival turns play, so the ship phase flood lands on its own beat. */
  private heldWater: Map<string, number> | null = null;
  /** Managers who escape during queued playback: keep drawing them until their chopper event plays. */
  private pendingEscapeIds: Set<ManagerId> = new Set();
  private surgeTimer = 0;
  private camFocusX = SHIP_ORIGIN_X;
  private camFocusZoom = 1;
  private lastBaseZoom = 0;

  // ---- Player turn helpers ----
  private endTurnWarnAtMs = -Infinity;
  private endTurnWarnTimer: Phaser.Time.TimerEvent | null = null;
  /** Room picked with Tab (acts like a hover target until the pointer moves). */
  private keyboardRoomId: string | null = null;
  private reachCache: { key: string; byRoom: Map<string, ReachableRoom> } | null = null;
  private previewCache: { key: string; previews: Record<string, RoomTargetPreview> } | null = null;
  private pathCache: { key: string; path: PathResult } | null = null;

  constructor() {
    super('ShipPlayScene');
    try {
      const saved = Number(localStorage.getItem(SPEED_STORAGE_KEY));
      if (saved === 1 || saved === 2 || saved === 4) {
        this.gameSpeed = saved;
        this.fastMode = saved > 1;
      }
    } catch {
      // ignore storage errors
    }
  }

  public cycleGameSpeed(): GameSpeedPreset {
    const order: GameSpeedPreset[] = [1, 2, 4];
    const next = order[(order.indexOf(this.gameSpeed) + 1) % order.length];
    this.gameSpeed = next;
    this.fastMode = next > 1;
    try {
      localStorage.setItem(SPEED_STORAGE_KEY, String(next));
    } catch {
      // ignore
    }
    return next;
  }

  public get isAnimating(): boolean {
    return this.animQueue.length > 0 || this.activeMoves.length > 0 || this.beatWaitTimer > 0;
  }

  /** The player may issue commands: their turn, nothing animating, match still running. */
  private get canPlayerAct(): boolean {
    return Boolean(this.sim) && !this.isAnimating && this.sim.isPlayerTurn && this.sim.outcome === 'ongoing';
  }

  /** Simulation speed for playback (the squeeze only applies to rival turns). */
  private get playbackSpeed(): number {
    return this.gameSpeed * this.turnTimeScale;
  }

  public toggleBeautifyFx(): boolean {
    this.beautifyFx = !this.beautifyFx;
    this.syncCameraPostFx();
    return this.beautifyFx;
  }

  private syncCameraPostFx(): void {
    const cam = this.cameras?.main;
    if (!cam || !cam.postFX || this.game.renderer.type !== Phaser.WEBGL) return;
    cam.postFX.clear();
    if (this.beautifyFx) {
      // Optional micro-bloom only when toggled on manually — zero vignette shadow!
      cam.postFX.addBloom(0xffffff, 1, 1, 0.65, 0.08, 2);
    }
  }

  public preload(): void {
    for (const id of ALL_MANAGER_IDS) {
      this.load.image(RIVAL_PROFILES[id].portraitKey, RIVAL_PROFILES[id].portraitPath);
    }

    this.load.image('world_ocean', 'assets/world/ocean_bg.png');
    this.load.image('ocean_layer_horizon', 'assets/world/ocean_layer_horizon.png');
    this.load.image('ocean_layer_mid', 'assets/world/ocean_layer_mid.png');
    this.load.image('ocean_layer_fore', 'assets/world/ocean_layer_fore.png');
    this.load.image('fx_surf_bow', 'assets/sprites/fx_surf_bow.png');
    this.load.image('fx_surf_stern', 'assets/sprites/fx_surf_stern.png');
    this.load.image('room_tex_lounge', 'assets/world/room_lounge.png');
    this.load.image('room_tex_promenade', 'assets/world/room_promenade.png');
    this.load.image('room_tex_bridge', 'assets/world/room_bridge.png');
    this.load.image('room_tex_platform', 'assets/world/room_platform.png');
    this.load.image('room_tex_engine', 'assets/world/room_engine.png');

    this.load.image('ship_stern', 'assets/world/ship_stern.png');
    this.load.image('ship_bow', 'assets/world/ship_bow.png');
    this.load.image('ship_funnel', 'assets/world/ship_funnel.png');
    this.load.image('ship_helipad', 'assets/world/ship_helipad.png');

    this.load.image('prop_breach', 'assets/sprites/prop_breach.png');
    this.load.image('prop_ai_banner', 'assets/sprites/prop_ai_banner.png');
    this.load.image('prop_tube', 'assets/sprites/prop_tube.png');
    this.load.image('prop_kiosk', 'assets/sprites/prop_kiosk.png');
    preloadShipCompartmentProps(this);

    for (const id of ALL_MANAGER_IDS) {
      this.load.image(`spr_${id}_0`, `assets/sprites/${id}_0.png`);
      this.load.image(`spr_${id}_1`, `assets/sprites/${id}_1.png`);
      this.load.image(`spr_${id}_2`, `assets/sprites/${id}_2.png`);
    }
    this.load.image('spr_hd_helicopter', 'assets/sprites/helicopter.png');
  }

  public create(): void {
    buildProceduralArtAssets(this);
    registerPixelWaterTextures(this);
    registerShipCompartmentAssets(this);

    const funnelKey = this.textures.exists('hd_ship_funnel') ? 'hd_ship_funnel' : 'ship_funnel';
    const sternKey = this.textures.exists('hd_ship_stern') ? 'hd_ship_stern' : 'ship_stern';
    const bowKey = this.textures.exists('hd_ship_bow') ? 'hd_ship_bow' : 'ship_bow';
    const helipadKey = this.textures.exists('hd_ship_helipad') ? 'hd_ship_helipad' : 'ship_helipad';

    this.cameras.main.setZoom(1.6);
    this.cameras.main.centerOn(SHIP_ORIGIN_X, 358);
    this.syncCameraPostFx();

    this.oceanStage = new ParallaxOceanStage(this);

    this.shipContainer = this.add.container(SHIP_ORIGIN_X, SHIP_ORIGIN_Y - 4);
    this.smokeLayer = this.add.container(0, 0);
    this.hullUnderGraphics = this.add.graphics();
    this.exteriorShellLayer = this.add.container(0, 0);
    this.roomBgLayer = this.add.container(0, 0);
    this.roomAnimGraphics = this.add.graphics();
    this.roomCompLayer = this.add.container(0, 0);
    this.ladderLayer = this.add.container(0, 0);
    this.propLayer = this.add.container(0, 0);
    this.charLayer = this.add.container(0, 0);
    this.waterRenderer = new CompartmentWaterRenderer(this);
    this.fxGraphics = this.add.graphics();
    this.tacticalOverlayGraphics = this.add.graphics();
    this.lightLayer = this.add.container(0, 0);
    this.labelLayer = this.add.container(0, 0);
    this.chipLayer = this.add.container(0, 0);

    this.exteriorImgs.funnel1 = this.add.image(0, 0, funnelKey).setOrigin(0.5, 1);
    this.exteriorImgs.funnel2 = this.add.image(0, 0, funnelKey).setOrigin(0.5, 1);
    this.keelTile = this.add.tileSprite(0, 0, 768, 32, 'tex_keel_plate').setOrigin(0, 1);
    this.exteriorImgs.stern = this.add.image(0, 0, sternKey).setOrigin(1, 1);
    this.exteriorImgs.bow = this.add.image(0, 0, bowKey).setOrigin(0, 1);
    this.exteriorImgs.helipad = this.add.image(0, 0, helipadKey).setOrigin(0, 1);

    this.exteriorShellLayer.add([
      this.exteriorImgs.funnel1,
      this.exteriorImgs.funnel2,
      this.keelTile,
      this.exteriorImgs.stern,
      this.exteriorImgs.bow,
      this.exteriorImgs.helipad,
    ]);

    this.ladderTiles = LADDER_SHAFTS.map(() =>
      this.add.tileSprite(0, 0, 22, 300, 'tex_brass_ladder').setOrigin(0.5, 0),
    );
    this.ladderLayer.add(this.ladderTiles);

    this.shipContainer.add([
      this.smokeLayer,
      this.hullUnderGraphics,
      this.exteriorShellLayer,
      this.roomBgLayer,
      this.roomAnimGraphics,
      this.roomCompLayer,
      this.ladderLayer,
      this.propLayer,
      this.charLayer,
      this.waterRenderer.root,
      this.fxGraphics,
      this.tacticalOverlayGraphics,
      this.lightLayer,
      this.labelLayer,
      this.chipLayer,
    ]);

    this.oceanStage.bringForegroundToTop();

    if (this.input.keyboard) {
      this.keys = this.input.keyboard.addKeys({
        ONE: Phaser.Input.Keyboard.KeyCodes.ONE,
        TWO: Phaser.Input.Keyboard.KeyCodes.TWO,
        THREE: Phaser.Input.Keyboard.KeyCodes.THREE,
        FOUR: Phaser.Input.Keyboard.KeyCodes.FOUR,
        Q: Phaser.Input.Keyboard.KeyCodes.Q,
        E: Phaser.Input.Keyboard.KeyCodes.E,
        P: Phaser.Input.Keyboard.KeyCodes.P,
        V: Phaser.Input.Keyboard.KeyCodes.V,
        H: Phaser.Input.Keyboard.KeyCodes.H,
        Z: Phaser.Input.Keyboard.KeyCodes.Z,
        R: Phaser.Input.Keyboard.KeyCodes.R,
        SPACE: Phaser.Input.Keyboard.KeyCodes.SPACE,
        ENTER: Phaser.Input.Keyboard.KeyCodes.ENTER,
        ESC: Phaser.Input.Keyboard.KeyCodes.ESC,
        TAB: Phaser.Input.Keyboard.KeyCodes.TAB,
      }) as Record<string, Phaser.Input.Keyboard.Key>;

      this.keys.SPACE.on('down', () => {
        if (!this.inputEnabled) return;
        // During rival turns / the ship phase, Space skips the playback instead.
        if (this.rivalPlaybackActive) this.skipRivalPlayback();
        else this.requestEndSprint();
      });
      this.keys.ENTER.on('down', () => {
        if (!this.inputEnabled) return;
        // Enter confirms the Tab-selected room; with no keyboard target it ends the turn as before.
        if (this.keyboardRoomId) this.activateKeyboardRoom();
        else if (this.rivalPlaybackActive) this.skipRivalPlayback();
        else this.requestEndSprint();
      });
      this.keys.TAB.on('down', (_key: Phaser.Input.Keyboard.Key, ev: KeyboardEvent) => {
        if (this.inputEnabled) this.cycleKeyboardRoom(ev?.shiftKey ? -1 : 1);
      });
      this.keys.ESC.on('down', () => {
        if (!this.inputEnabled) return;
        this.onRoomQuickMenu?.(null);
        if (this.keyboardRoomId) {
          this.keyboardRoomId = null;
          this.hoveredShipPoint = null;
          this.syncHoverInspector();
        }
        if (this.selectedHandUid) {
          this.selectedHandUid = null;
          this.onHudSync?.(this.sim, false);
        }
      });
      this.keys.Z.on('down', () => {
        if (this.inputEnabled) this.requestUndo();
      });
      this.keys.R.on('down', () => {
        if (this.inputEnabled) this.requestResetSprint();
      });
      this.keys.ONE.on('down', () => {
        if (this.inputEnabled) this.handleHandKeyShortcut(0);
      });
      this.keys.TWO.on('down', () => {
        if (this.inputEnabled) this.handleHandKeyShortcut(1);
      });
      this.keys.THREE.on('down', () => {
        if (this.inputEnabled) this.handleHandKeyShortcut(2);
      });
      this.keys.FOUR.on('down', () => {
        if (this.inputEnabled) this.handleHandKeyShortcut(3);
      });
      this.keys.H.on('down', () => {
        if (this.inputEnabled) this.requestHustle();
      });
      this.keys.Q.on('down', () => {
        if (this.inputEnabled) this.requestUseGadget();
      });
      this.keys.E.on('down', () => {
        if (this.inputEnabled) this.requestUseLoot();
      });
      this.keys.P.on('down', () => {
        if (this.inputEnabled) this.requestTogglePinCard();
      });
      this.keys.V.on('down', () => {
        if (this.inputEnabled) {
          sfx.playClick();
          this.cycleGameSpeed();
          this.onHudSync?.(this.sim, this.isAnimating);
        }
      });
    }

    this.input.on('pointermove', (pointer: Phaser.Input.Pointer) => {
      if (!this.inputEnabled || !this.sim || !this.shipContainer) return;
      const inv = this.shipContainer.getLocalPoint(pointer.worldX, pointer.worldY);
      const shipX = inv.x + SHIP_ORIGIN_X;
      const shipY = inv.y + SHIP_ORIGIN_Y;
      const room = this.findRoomAtShipPoint(shipX, shipY);
      this.keyboardRoomId = null;
      this.hoveredShipPoint = { shipX, shipY, room };
      this.hoveredRivalId = this.findRivalAtShipPoint(shipX, shipY);
      this.updateCanvasCursor(room);
      this.syncHoverInspector();
    });

    this.input.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      if (!this.inputEnabled || !this.sim || this.sim.outcome !== 'ongoing') return;
      if (this.isAnimating) return;
      const inv = this.shipContainer.getLocalPoint(pointer.worldX, pointer.worldY);
      const room = this.findRoomAtShipPoint(inv.x + SHIP_ORIGIN_X, inv.y + SHIP_ORIGIN_Y);
      this.keyboardRoomId = null;
      this.handleRoomClick(
        room,
        (pointer.x / Math.max(1, this.scale.width)) * 100,
        (pointer.y / Math.max(1, this.scale.height)) * 100,
      );
    });
  }

  /** Room under a point in ship space (room coordinates). Uses each room's own rectangle. */
  private findRoomAtShipPoint(shipX: number, shipY: number): RoomState | null {
    if (!this.sim) return null;
    return (
      this.sim.rooms.find(
        (r) =>
          shipX >= r.x - 4 &&
          shipX <= r.x + r.width + 4 &&
          shipY >= r.y - 4 &&
          shipY <= r.y + r.height + 4,
      ) ?? null
    );
  }

  /** Rival sprite under the pointer (for the intent line highlight). */
  private findRivalAtShipPoint(shipX: number, shipY: number): ManagerId | null {
    if (!this.sim) return null;
    for (const id of this.sim.activeManagerIds) {
      const m = this.sim.managers[id];
      if (m.isPlayer || m.status !== 'active') continue;
      const v = this.visualActors.get(id);
      if (!v) continue;
      const floorY = this.getDeckFloorLocalY(v.deck, v.x) + SHIP_ORIGIN_Y;
      if (Math.abs(shipX - v.x) <= 16 && shipY <= floorY + 2 && shipY >= floorY - MANAGER_HEIGHT_TALL_PX - 16) {
        return id;
      }
    }
    return null;
  }

  public loadSimulation(sim: GameSimulation): void {
    this.sim = sim;
    this.animQueue = [];
    this.activeMoves = [];
    this.beatWaitTimer = 0;
    this.matchEndedDispatched = false;
    this.lastChopperPhase = sim.helicopter.phase;
    this.particles = [];
    this.shockwaves = [];
    this.hoveredRivalId = null;
    this.selectedHandUid = null;
    this.hoveredHandUid = null;
    this.cashComboCounter = 0;
    this.lastInspectKey = '';
    this.rivalPlaybackActive = false;
    this.playbackActorId = null;
    this.turnTimeScale = 1;
    this.heldWater = null;
    this.pendingEscapeIds.clear();
    this.surgeTimer = 0;
    this.keyboardRoomId = null;
    this.hoveredShipPoint = null;
    this.reachCache = null;
    this.previewCache = null;
    this.pathCache = null;
    this.clearEndTurnWarning();
    for (const p of this.pillarPool.values()) p.destroy();
    this.pillarPool.clear();

    for (const pt of this.popTexts) pt.obj.destroy();
    this.popTexts = [];
    for (const ch of this.arcTokens) ch.container.destroy();
    this.arcTokens = [];

    for (const g of this.girderPool.values()) g.destroy();
    this.girderPool.clear();
    for (const img of this.roomBgPool.values()) img.destroy();
    this.roomBgPool.clear();
    for (const img of this.compSpritePool.values()) img.destroy();
    this.compSpritePool.clear();
    for (const img of this.propPool.values()) img.destroy();
    this.propPool.clear();
    for (const img of this.spritePool.values()) img.destroy();
    this.spritePool.clear();
    for (const img of this.lightPool.values()) img.destroy();
    this.lightPool.clear();
    for (const txt of this.labelPool.values()) txt.destroy();
    this.labelPool.clear();
    this.waterRenderer?.clearPools();

    this.lastXMap.clear();
    this.facingLeftMap.clear();
    this.visualActors.clear();
    this.syncVisualStateImmediately();
    this.onRivalPlaybackChange?.(false);
    this.onTurnLogLine?.(null);
    if (sim.outcome === 'ongoing') {
      this.onTurnBanner?.(
        sim.isPlayerTurn
          ? { kind: 'player_turn', round: sim.round, managerId: sim.playerId }
          : { kind: 'round_start', round: sim.round, turnOrder: [...sim.turnOrder] },
      );
    }
    this.onHudSync?.(this.sim, false);
  }

  public syncVisualStateImmediately(): void {
    if (!this.sim) return;
    const prevActors = new Map(this.visualActors);
    this.visualActors.clear();
    for (let idx = 0; idx < this.sim.activeManagerIds.length; idx++) {
      const id = this.sim.activeManagerIds[idx];
      const m = this.sim.managers[id];
      const prev = prevActors.get(id);
      this.visualActors.set(id, {
        deck: m.deck,
        x: m.x,
        walking: false,
        climbing: false,
        swingTimer: prev?.swingTimer ?? 0,
        actionDuration: prev?.actionDuration ?? 0.72,
        actionKind: prev?.actionKind ?? 'fix',
        landSquashTimer: prev?.landSquashTimer ?? 0,
        breathPhase: prev?.breathPhase ?? idx * 1.55,
        blinkTimer: prev?.blinkTimer ?? 0,
        nextBlinkIn: prev?.nextBlinkIn ?? 1.1 + idx * 0.95,
        queuedDoubleBlink: prev?.queuedDoubleBlink ?? false,
        fidgetTimer: prev?.fidgetTimer ?? 0,
        fidgetSparked: prev?.fidgetSparked ?? false,
        nextFidgetIn: prev?.nextFidgetIn ?? 2.2 + idx * 1.65,
        stepFxAccum: 0,
        sweatAccum: prev?.sweatAccum ?? idx * 0.3,
      });
    }
    this.visualWater.clear();
    for (const r of this.sim.rooms) {
      this.visualWater.set(r.id, r.water);
    }
    this.visualTiltDeg = this.sim.shipTiltDeg;
    this.heldWater = null;
    this.pendingEscapeIds.clear();
    this.reachCache = null;
    this.previewCache = null;
    this.pathCache = null;
  }

  /** Water level to DRAW for a room: frozen at its pre-playback value until the ship phase plays. */
  private shownWater(room: RoomState): number {
    return this.heldWater?.get(room.id) ?? room.water;
  }

  public update(_time: number, deltaMs: number): void {
    if (!this.sim || !this.shipContainer) return;
    const dt = Math.min(0.05, deltaMs / 1000);
    const sec = _time / 1000;

    const wasAnimating = this.isAnimating;
    this.stepAnimSequencer(dt);
    this.stepCameraFraming(dt);
    this.stepSmoothWaterAndSwings(dt);
    this.stepAmbientEmitters(dt);
    this.stepParticlesPopTextsAndTokens(dt);

    this.oceanStage.render({
      timeSec: sec,
      dt,
      globalFlood: this.sim.globalFlood,
      shipTiltDeg: this.visualTiltDeg,
      sprint: this.sim.sprint,
      hullBottomY: Math.max(...this.sim.rooms.map((r) => r.y + r.height)),
    });
    this.renderCutawayShip(sec);
    this.renderTacticalOverlays(sec);
    this.emitWorldHudAnchors();

    if (wasAnimating && !this.isAnimating) {
      this.finishPlayback();
    }

    if (this.sim.helicopter.phase !== this.lastChopperPhase) {
      if (this.sim.helicopter.phase === 'approaching' || this.sim.helicopter.phase === 'hovering') {
        sfx.playChopperSiren();
      }
      this.lastChopperPhase = this.sim.helicopter.phase;
    }

    if (this.sim.outcome !== 'ongoing' && !this.isAnimating && !this.matchEndedDispatched) {
      this.matchEndedDispatched = true;
      if (this.sim.outcome === 'player_escaped' || this.sim.outcome === 'player_saved_ship') {
        sfx.playEscapeChime();
      } else {
        sfx.playAlarm();
      }
      this.time.delayedCall(520, () => {
        this.onMatchFinished?.(this.sim);
      });
    }
  }

  /**
   * Hero-ship framing derived from the room grid: the hull (bow to stern) fills ~92% of the
   * view width when the viewport is wide enough, and all decks plus funnels and waterline
   * always fit vertically. During a rival's turn the camera leans toward that rival.
   */
  private stepCameraFraming(dt: number): void {
    const cam = this.cameras.main;
    const rooms = this.sim.rooms;
    const top = Math.min(...rooms.map((r) => r.y));
    const bottom = Math.max(...rooms.map((r) => r.y + r.height));
    // Bow + stern art add ~170 px each side of the room grid; funnels ~62 px above the roof.
    const shipSpanW = SHIP_RIGHT_X - SHIP_LEFT_X + 340;
    const desiredWorldW = shipSpanW / 0.92;
    const viewTop = top - 80;
    const viewBottom = bottom + 144;
    const desiredWorldH = viewBottom - viewTop;
    const baseZoom = Math.max(0.5, Math.min(cam.width / desiredWorldW, cam.height / desiredWorldH));
    const baseCamY = (viewTop + viewBottom) * 0.5;

    let focusX = SHIP_ORIGIN_X;
    let focusZoom = 1;
    const actor = this.playbackActorId ? this.visualActors.get(this.playbackActorId) : undefined;
    if (actor) {
      focusX = SHIP_ORIGIN_X + (actor.x - SHIP_ORIGIN_X) * 0.32;
      focusZoom = 1.05;
    }
    const ease = Math.min(1, dt * 4.5);
    this.camFocusX += (focusX - this.camFocusX) * ease;
    this.camFocusZoom += (focusZoom - this.camFocusZoom) * ease;
    if (Math.abs(this.camFocusX - focusX) < 0.05) this.camFocusX = focusX;
    if (Math.abs(this.camFocusZoom - focusZoom) < 0.0005) this.camFocusZoom = focusZoom;

    const zoom = baseZoom * this.camFocusZoom;
    if (
      Math.abs(cam.zoom - zoom) > 0.0015 ||
      Math.abs(baseZoom - this.lastBaseZoom) > 0.0001 ||
      Math.abs(cam.midPoint.x - this.camFocusX) > 0.25 ||
      Math.abs(cam.midPoint.y - baseCamY) > 0.5
    ) {
      this.lastBaseZoom = baseZoom;
      cam.setZoom(zoom);
      cam.centerOn(this.camFocusX, baseCamY);
    }
  }

  /** Runs once when the animation queue drains: snap to the simulation and hand control back. */
  private finishPlayback(): void {
    this.playbackActorId = null;
    this.turnTimeScale = 1;
    this.syncVisualStateImmediately();
    if (this.rivalPlaybackActive) {
      this.rivalPlaybackActive = false;
      this.onRivalPlaybackChange?.(false);
    }
    this.lastInspectKey = '';
    this.syncHoverInspector();
    this.onHudSync?.(this.sim, false);
  }

  private projectShipLocalToViewportPct(localX: number, localY: number): { xPct: number; yPct: number } {
    const cam = this.cameras.main;
    const rad = this.shipContainer.rotation;
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);
    const worldX = this.shipContainer.x + localX * cos - localY * sin;
    const worldY = this.shipContainer.y + localX * sin + localY * cos;
    const vw = Math.max(1, cam.worldView.width);
    const vh = Math.max(1, cam.worldView.height);
    return {
      xPct: ((worldX - cam.worldView.x) / vw) * 100,
      yPct: ((worldY - cam.worldView.y) / vh) * 100,
    };
  }

  private emitWorldHudAnchors(): void {
    if (!this.onWorldAnchorsSync || !this.sim || !this.shipContainer) return;
    const helipadRoom = this.sim.rooms.find((r) => r.id === 'helipad');
    const bottomRoomY = Math.max(...this.sim.rooms.map((r) => r.y + r.height));
    const heliActive =
      this.sim.helicopter.phase === 'approaching' || this.sim.helicopter.phase === 'hovering';

    const helipadGantry = helipadRoom
      ? this.projectShipLocalToViewportPct(
          helipadRoom.x + helipadRoom.width * 0.5 - SHIP_ORIGIN_X,
          helipadRoom.y + helipadRoom.height - (heliActive ? 18 : 54) - SHIP_ORIGIN_Y,
        )
      : { xPct: 78, yPct: 24 };

    const keelHullPlaque = this.projectShipLocalToViewportPct(
      (SHIP_LEFT_X + SHIP_RIGHT_X) * 0.5 - SHIP_ORIGIN_X,
      bottomRoomY + 13 - SHIP_ORIGIN_Y,
    );

    const rooms: WorldHudAnchorsPayload['rooms'] = {};
    const hoveredId = this.hoveredShipPoint?.room?.id ?? null;
    const playerRoomId = this.sim.player?.roomId ?? '';
    const playerActive = this.sim.player?.status === 'active';
    const reach = this.getReachMap();
    for (const room of this.sim.rooms) {
      const rx = room.x - SHIP_ORIGIN_X;
      const ry = room.y - SHIP_ORIGIN_Y;
      const center = this.projectShipLocalToViewportPct(rx + room.width * 0.5, ry + room.height - 20);
      const top = this.projectShipLocalToViewportPct(rx + room.width * 0.5, ry + 14);
      const left = this.projectShipLocalToViewportPct(rx, ry + room.height * 0.5);
      const right = this.projectShipLocalToViewportPct(rx + room.width, ry + room.height * 0.5);
      const ladder = roomHasLadder(room)
        ? this.projectShipLocalToViewportPct(LADDER_X[room.col] - SHIP_ORIGIN_X, ry + room.height - 21)
        : center;
      const rr = reach.get(room.id);
      const isHere = playerActive && room.id === playerRoomId;
      rooms[room.id] = {
        centerXPct: center.xPct,
        bottomRailYPct: center.yPct,
        topYPct: top.yPct,
        ladderXPct: ladder.xPct,
        leftXPct: left.xPct,
        rightXPct: right.xPct,
        isHovered: hoveredId === room.id,
        mpCost: isHere ? 0 : this.getWalkCost(room.id),
        reach: isHere ? 'here' : !rr ? 'none' : rr.inBudget ? 'now' : 'hustle',
      };
    }

    this.onWorldAnchorsSync({
      helipadGantry,
      keelHullPlaque,
      rooms,
      hasActiveCardPreview: Boolean(this.getActivePreviewCardId()),
    });
  }

  // ==================== CARD SELECTION, ROOM TARGETING & SHORTCUTS ====================

  private getActivePreviewCardId(): DeckCardId | null {
    const uid = this.draggingHandUid ?? this.hoveredHandUid ?? this.selectedHandUid;
    if (!uid || !this.sim) return null;
    const found = this.sim.playerHand.find((c) => c.uid === uid && !c.played);
    return found ? found.cardId : null;
  }

  // ---- Cached tactical queries (pathfinding is cheap, but these are asked for every frame) ----

  private tacticalKeyFrame = -1;
  private tacticalKey = '';

  /** Changes whenever anything that affects walking costs or card / station legality changes. */
  private getTacticalStateKey(): string {
    const frame = this.game.loop.frame;
    if (frame === this.tacticalKeyFrame) return this.tacticalKey;
    const s = this.sim;
    const p = s.player;
    let sig = `${s.round}_${s.activeTurnIdx}_${s.phase}_${p.roomId}_${p.mp}_${p.ap}_${p.status}_${p.firePoleActive ? 1 : 0}${p.skeletonKeyActive ? 1 : 0}_`;
    sig += `${s.playerHand.filter((c) => !c.played).length}_${Object.keys(s.stationClaims).length}_`;
    for (const sh of s.shutters) sig += `s${sh.col}${sh.betweenDeckLow}`;
    for (const r of s.rooms) {
      sig += `|${r.water}${r.bulkheadClosed ? 'b' : ''}${r.crisis ? 'c' : ''}${r.forecastCrisis ? 'f' : ''}${r.patchState ?? ''}${r.latentDefect ? 'd' : ''}${r.lootCrate ?? ''}${r.ownerId ?? ''}`;
    }
    this.tacticalKeyFrame = frame;
    this.tacticalKey = sig;
    return sig;
  }

  private invalidateTacticalCaches(): void {
    this.tacticalKeyFrame = -1;
    this.reachCache = null;
    this.previewCache = null;
    this.pathCache = null;
    this.lastInspectKey = '';
  }

  /** Rooms the player can walk to this turn (with current MP, or by Hustling), keyed by room id. */
  private getReachMap(): Map<string, ReachableRoom> {
    const key = this.getTacticalStateKey();
    if (!this.reachCache || this.reachCache.key !== key) {
      const byRoom = new Map<string, ReachableRoom>();
      for (const rr of this.sim.getReachableRooms(this.sim.playerId)) byRoom.set(rr.roomId, rr);
      this.reachCache = { key, byRoom };
    }
    return this.reachCache.byRoom;
  }

  /** Full MP cost for the player to walk to a room (0 = here, 99 = cut off). */
  private getWalkCost(roomId: string): number {
    const p = this.sim.player;
    if (!p || p.status !== 'active') return 99;
    if (p.roomId === roomId) return 0;
    const inReach = this.getReachMap().get(roomId);
    if (inReach) return inReach.mpCost;
    const path = this.getPlayerPath(roomId);
    return path.reachable && !path.blocked ? path.mpCost : 99;
  }

  private getCardPreviews(cardId: DeckCardId): Record<string, RoomTargetPreview> {
    const key = `${cardId}#${this.getTacticalStateKey()}`;
    if (!this.previewCache || this.previewCache.key !== key) {
      this.previewCache = { key, previews: this.sim.getCardRoomPreviews(cardId) };
    }
    return this.previewCache.previews;
  }

  /** The player's real route to a room (one entry cached: the hovered room). */
  private getPlayerPath(roomId: string): PathResult {
    const key = `${roomId}#${this.getTacticalStateKey()}`;
    if (!this.pathCache || this.pathCache.key !== key) {
      this.pathCache = { key, path: this.sim.findShortestPath(this.sim.playerId, roomId) };
    }
    return this.pathCache.path;
  }

  public beginCardDrag(handUid: string): void {
    if (!this.canPlayerAct) return;
    const slot = this.sim.playerHand.find((c) => c.uid === handUid && !c.played);
    if (!slot) return;
    this.onRoomQuickMenu?.(null);
    this.draggingHandUid = handUid;
    this.selectedHandUid = handUid;
    this.onHudSync?.(this.sim, false);
  }

  public updateCardDragClientPoint(clientX: number, clientY: number): RoomState | null {
    if (!this.sim || !this.shipContainer || !this.sys.game.canvas) return null;
    const rect = this.sys.game.canvas.getBoundingClientRect();
    if (
      clientX < rect.left ||
      clientX > rect.right ||
      clientY < rect.top ||
      clientY > rect.bottom
    ) {
      this.hoveredShipPoint = null;
      return null;
    }
    const canvasX = ((clientX - rect.left) / Math.max(1, rect.width)) * this.scale.width;
    const canvasY = ((clientY - rect.top) / Math.max(1, rect.height)) * this.scale.height;
    const worldPt = this.cameras.main.getWorldPoint(canvasX, canvasY);
    const inv = this.shipContainer.getLocalPoint(worldPt.x, worldPt.y);
    const shipX = inv.x + SHIP_ORIGIN_X;
    const shipY = inv.y + SHIP_ORIGIN_Y;
    const room = this.findRoomAtShipPoint(shipX, shipY);
    this.keyboardRoomId = null;
    this.hoveredShipPoint = { shipX, shipY, room };
    this.updateCanvasCursor(room);
    return room;
  }

  public endCardDragAtClientPoint(clientX: number, clientY: number): boolean {
    const uid = this.draggingHandUid;
    this.draggingHandUid = null;
    if (!uid || !this.canPlayerAct) {
      return false;
    }
    const room = this.updateCardDragClientPoint(clientX, clientY);
    const slot = this.sim.playerHand.find((c) => c.uid === uid && !c.played);
    if (room && slot) {
      const pv = this.getCardPreviews(slot.cardId)[room.id];
      // playHandCard walks into range first when the preview says validAfterMove.
      if (pv?.valid || pv?.validAfterMove) {
        this.selectedHandUid = null;
        this.hoveredHandUid = null;
        this.runPlayerSimAction(() => this.sim.playHandCard(uid, room.id));
        return true;
      }
    }
    this.onHudSync?.(this.sim, false);
    return false;
  }

  public selectOrToggleHandCard(handUid: string): void {
    if (!this.canPlayerAct) return;
    const slot = this.sim.playerHand.find((c) => c.uid === handUid && !c.played);
    if (!slot) return;

    sfx.playClick();
    this.onRoomQuickMenu?.(null);
    // Clicking an already-selected card auto-targets its best room for fast 2-click play!
    if (this.selectedHandUid === handUid) {
      const bestRoomId = this.sim.getBestTargetForCard(slot.cardId);
      const bestPv = bestRoomId ? this.getCardPreviews(slot.cardId)[bestRoomId] : undefined;
      if (bestRoomId && (bestPv?.valid || bestPv?.validAfterMove)) {
        this.selectedHandUid = null;
        this.runPlayerSimAction(() => this.sim.playHandCard(handUid, bestRoomId));
        return;
      }
      this.selectedHandUid = null;
    } else {
      const previews = this.getCardPreviews(slot.cardId);
      const playable = Object.values(previews).filter((pv) => pv.valid || pv.validAfterMove);
      const validRooms = playable.filter((pv) => pv.valid);
      // Exactly one possible target and no walking needed (self-target tricks, lone REMOTE targets): play in 1 click.
      // Anything that would spend MP waits for an explicit room click.
      if (playable.length === 1 && validRooms.length === 1) {
        this.selectedHandUid = null;
        this.runPlayerSimAction(() => this.sim.playHandCard(handUid, validRooms[0].roomId));
        return;
      }
      this.selectedHandUid = handUid;
    }
    this.syncHoverInspector();
    this.onHudSync?.(this.sim, false);
  }

  private handleHandKeyShortcut(index: number): void {
    if (!this.canPlayerAct) return;
    const slot = this.sim.playerHand[index];
    if (!slot || slot.played) return;
    this.selectOrToggleHandCard(slot.uid);
  }

  public walkToHelipad(): void {
    if (!this.canPlayerAct) return;
    this.selectedHandUid = null;
    this.onRoomQuickMenu?.(null);
    this.runPlayerSimAction(() => this.sim.movePlayerToRoom('helipad'));
  }

  /** Use a room's Station Action (the simulation walks the player there first when MP allows). */
  public requestUseStation(roomId: string): void {
    if (!this.canPlayerAct) return;
    this.selectedHandUid = null;
    this.onRoomQuickMenu?.(null);
    this.runPlayerSimAction(() => this.sim.useRoomStation(roomId));
  }

  public walkToRoom(roomId: string): void {
    if (!this.canPlayerAct) return;
    this.selectedHandUid = null;
    this.onRoomQuickMenu?.(null);
    this.runPlayerSimAction(() => this.sim.movePlayerToRoom(roomId));
  }

  public playCardDirectlyOnRoom(handUid: string, roomId: string): void {
    if (!this.canPlayerAct) return;
    this.selectedHandUid = null;
    this.onRoomQuickMenu?.(null);
    this.runPlayerSimAction(() => this.sim.playHandCard(handUid, roomId));
  }

  public cancelHandSelection(): void {
    this.selectedHandUid = null;
    this.onRoomQuickMenu?.(null);
    this.onHudSync?.(this.sim, false);
  }

  public requestTogglePinCard(handUid?: string): void {
    if (!this.canPlayerAct) return;
    const targetUid =
      handUid ??
      this.hoveredHandUid ??
      this.selectedHandUid ??
      this.sim.playerHand.find((s) => !s.played)?.uid;
    if (!targetUid) return;
    if (this.sim.togglePinHandCard(targetUid)) {
      sfx.playClick();
      this.onHudSync?.(this.sim, false);
    }
  }

  public requestHustle(): void {
    if (!this.canPlayerAct) return;
    // Hustle: 1 AP -> +2 MP (undoable like a move).
    this.onRoomQuickMenu?.(null);
    this.runPlayerSimAction(() => this.sim.hustle());
  }

  public requestUseGadget(): void {
    if (!this.canPlayerAct) return;
    this.selectedHandUid = null;
    this.onRoomQuickMenu?.(null);
    this.runPlayerSimAction(() => this.sim.usePlayerGadget());
  }

  public requestUseLoot(): void {
    if (!this.canPlayerAct) return;
    this.selectedHandUid = null;
    this.onRoomQuickMenu?.(null);
    this.runPlayerSimAction(() => this.sim.usePlayerLoot());
  }

  public executeDirectRoomChoice(kind: 'principled' | 'shortcut' | 'blame', roomId: string): void {
    if (!this.canPlayerAct) return;
    this.selectedHandUid = null;
    this.onRoomQuickMenu?.(null);
    if (kind === 'principled') {
      this.runPlayerSimAction(() => this.sim.executeDirectPrincipledFix(roomId));
    } else if (kind === 'shortcut') {
      this.runPlayerSimAction(() => this.sim.executeDirectAiShortcut(roomId));
    } else {
      this.runPlayerSimAction(() => this.sim.executeDirectGitBlame(roomId));
    }
  }

  public requestPledgeSaveShip(): void {
    if (!this.canPlayerAct) return;
    this.selectedHandUid = null;
    this.onRoomQuickMenu?.(null);
    this.runPlayerSimAction(() => this.sim.pledgeStayAndSaveShip());
  }

  private updateCanvasCursor(room: RoomState | null): void {
    const canvas = this.sys.game.canvas;
    if (!canvas) return;
    if (!room || !this.canPlayerAct) {
      canvas.style.cursor = 'default';
      return;
    }
    const activeCardId = this.getActivePreviewCardId();
    if (activeCardId) {
      const pv = this.getCardPreviews(activeCardId)[room.id];
      canvas.style.cursor = pv?.valid || pv?.validAfterMove ? 'crosshair' : 'not-allowed';
      return;
    }
    canvas.style.cursor = 'pointer';
  }

  /** Tab / Shift+Tab: step through the rooms the player can reach (cheapest first), as a hover target. */
  private cycleKeyboardRoom(dir: 1 | -1): void {
    if (!this.canPlayerAct) return;
    const p = this.sim.player;
    if (!p || p.status !== 'active') return;
    const ids = [p.roomId, ...this.getReachMap().keys()];
    const cur = this.keyboardRoomId ? ids.indexOf(this.keyboardRoomId) : -1;
    const start = cur >= 0 ? cur : 0;
    const nextId = ids[(start + dir + ids.length) % ids.length];
    const room = this.sim.getRoom(nextId);
    if (!room) return;
    sfx.playClick();
    this.onRoomQuickMenu?.(null);
    this.keyboardRoomId = room.id;
    this.hoveredShipPoint = {
      shipX: room.x + room.width * 0.5,
      shipY: room.y + room.height * 0.5,
      room,
    };
    this.syncHoverInspector();
  }

  /** Enter on a Tab-selected room behaves like clicking it. */
  private activateKeyboardRoom(): void {
    const room = this.keyboardRoomId ? this.sim?.getRoom(this.keyboardRoomId) : undefined;
    if (!room || !this.canPlayerAct) return;
    const anchor = this.projectShipLocalToViewportPct(
      room.x + room.width * 0.5 - SHIP_ORIGIN_X,
      room.y + room.height * 0.5 - SHIP_ORIGIN_Y,
    );
    this.handleRoomClick(room, anchor.xPct, anchor.yPct);
  }

  private describePatchState(room: RoomState): string {
    if (room.patchState === 'reinforced') {
      return `🛡️ Reinforced${room.shieldReady ? ' (Shield Ready)' : ''}`;
    }
    if (room.patchState === 'patched') {
      if (room.latentDefect?.authorId === this.sim.playerId) {
        return `🤫 Your Hidden AI Slop (${room.latentDefect.turnsLeft}T fuse)`;
      }
      const byName = room.patchedBy ? RIVAL_PROFILES[room.patchedBy].name : 'Rival';
      const showTell = Boolean(
        room.latentDefect &&
          (room.latentDefect.turnsLeft <= 1 || this.sim.playerPerks.has('strict_linter_ci')),
      );
      return `✅ Patched by ${byName}${showTell ? ' ⚡ Suspect Glitch!' : ''}`;
    }
    return `Water ${room.water}/${MAX_ROOM_WATER} • Unreinforced`;
  }

  /** How the player would walk to a room right now: cost, whether a first step is affordable, Hustles needed. */
  private getWalkInfo(room: RoomState): {
    here: boolean;
    reachable: boolean;
    mpCost: number;
    canWalk: boolean;
    hustlesNeeded: number;
  } {
    const p = this.sim.player;
    if (!p || p.status !== 'active') {
      return { here: false, reachable: false, mpCost: 99, canWalk: false, hustlesNeeded: 99 };
    }
    if (p.roomId === room.id) {
      return { here: true, reachable: true, mpCost: 0, canWalk: false, hustlesNeeded: 0 };
    }
    const path = this.getPlayerPath(room.id);
    if (!path.reachable || path.blocked || path.segments.length === 0) {
      return { here: false, reachable: false, mpCost: 99, canWalk: false, hustlesNeeded: 99 };
    }
    return {
      here: false,
      reachable: true,
      mpCost: path.mpCost,
      // A partial move is allowed: only the first leg has to be affordable.
      canWalk: this.sim.isPlayerTurn && path.segments[0].mpCost <= p.mp,
      hustlesNeeded: this.sim.getMoveAffordability(this.sim.playerId, path.mpCost, 0).hustlesNeeded,
    };
  }

  private buildRoomQuickMenuPayload(
    room: RoomState,
    anchorXPercent: number,
    anchorYPercent: number,
  ): RoomQuickMenuPayload {
    const p = this.sim.player;
    const walk = this.getWalkInfo(room);
    const floods = room.deck < this.sim.maxDeck;
    const playableCards: RoomQuickMenuPayload['playableCards'] = [];
    for (const slot of this.sim.playerHand) {
      if (slot.played) continue;
      const preview = this.getCardPreviews(slot.cardId)[room.id];
      // Playable now, playable after walking, or a legal target that is only short on MP/AP (shown disabled).
      if (preview && (preview.valid || preview.validAfterMove || preview.legalTarget)) {
        playableCards.push({ handUid: slot.uid, cardId: slot.cardId, preview });
      }
    }
    return {
      room,
      anchorXPercent,
      anchorYPercent,
      playerMp: p.mp,
      playerAp: p.ap,
      canWalk: walk.canWalk,
      walkMpCost: walk.mpCost,
      walkHustlesNeeded: walk.hustlesNeeded,
      station: this.sim.getStationInfo(room.id),
      playableCards,
      dilemma: floods ? this.sim.getDirectRoomDilemmaOptions(room.id) : undefined,
      patchSummary: floods ? this.describePatchState(room) : undefined,
    };
  }

  /** A room was clicked (or confirmed with Enter). Movement only ever spends MP. */
  private handleRoomClick(
    room: RoomState | null,
    anchorXPercent: number,
    anchorYPercent: number,
  ): void {
    if (!this.canPlayerAct) return;
    const p = this.sim.player;
    if (!p || p.status !== 'active') return;

    if (!room) {
      this.onRoomQuickMenu?.(null);
      if (this.selectedHandUid) {
        this.selectedHandUid = null;
        this.onHudSync?.(this.sim, false);
      }
      return;
    }

    // 1. If a Tactical Card is selected, play it onto the clicked room!
    if (this.selectedHandUid) {
      this.onRoomQuickMenu?.(null);
      const slot = this.sim.playerHand.find((c) => c.uid === this.selectedHandUid && !c.played);
      if (slot) {
        const pv = this.getCardPreviews(slot.cardId)[room.id];
        // validAfterMove: playHandCard walks the player into range first (MP only).
        if (pv?.valid || pv?.validAfterMove) {
          const uid = this.selectedHandUid;
          this.selectedHandUid = null;
          this.runPlayerSimAction(() => this.sim.playHandCard(uid, room.id));
          return;
        }
      }
      // Clicked an invalid room — deselect card cleanly
      this.selectedHandUid = null;
      this.onHudSync?.(this.sim, false);
      return;
    }

    // 2. Plain room click: open the room menu (Walk for MP, Station Action, the three leak
    //    choices, playable cards). Every entry is carried out by the simulation, which walks
    //    the player there first when MP allows. Nothing here ever spends AP to move.
    const payload = this.buildRoomQuickMenuPayload(room, anchorXPercent, anchorYPercent);
    if (this.onRoomQuickMenu) {
      sfx.playClick();
      this.onRoomQuickMenu(payload);
      return;
    }
    // No HUD menu wired (headless / tests): fall back to a plain walk.
    if (payload.canWalk) {
      this.runPlayerSimAction(() => this.sim.movePlayerToRoom(room.id));
    } else {
      sfx.playAlarm();
    }
  }

  /** One-line hover summary, e.g. "3 MP → AI Demo 1 AP · +$180K". */
  private buildHoverSummaryTag(
    room: RoomState,
    cardId: DeckCardId | null,
    pv: RoomTargetPreview | null,
    walk: { here: boolean; reachable: boolean; mpCost: number },
  ): string {
    if (cardId) {
      if (!pv) return '';
      if (pv.valid || pv.validAfterMove) {
        const walkBit = pv.mpCost > 0 ? `${pv.mpCost} MP → ` : '';
        const rewardBit = pv.rewardText ? ` · ${pv.rewardText}` : '';
        return `${walkBit}${DECK_CARD_CATALOG[cardId].name} ${pv.totalApCost} AP${rewardBit}`;
      }
      return pv.rewardText;
    }
    if (!walk.reachable) return 'No route this turn';
    const walkBit = walk.here ? '' : `${walk.mpCost} MP → `;
    const station = this.sim.getStationInfo(room.id);
    if (station && station.legal) {
      const rewardBit = station.rewardText ? ` · ${station.rewardText}` : '';
      return `${walkBit}${station.label} ${station.apCost} AP${rewardBit}`;
    }
    if (walk.here) return station?.blockedReason ?? '';
    return `${walkBit}${room.shortName}`;
  }

  private syncHoverInspector(): void {
    if (!this.onHoverInspect || !this.sim) return;
    const room = this.hoveredShipPoint?.room ?? null;
    const cardId = this.getActivePreviewCardId();
    const key = `${room?.id ?? 'none'}_${cardId ?? 'none'}_${this.isAnimating ? 'a' : 'i'}_${this.getTacticalStateKey()}`;
    if (key === this.lastInspectKey) return;
    this.lastInspectKey = key;

    if (!room) {
      this.onHoverInspect(null);
      return;
    }

    const walk = this.getWalkInfo(room);
    const preview = cardId ? (this.getCardPreviews(cardId)[room.id] ?? null) : null;
    this.onHoverInspect({
      room,
      preview,
      cardName: cardId ? DECK_CARD_CATALOG[cardId].name : null,
      mpCost: walk.here ? 0 : walk.reachable ? walk.mpCost : null,
      hustlesNeeded: walk.hustlesNeeded,
      canMove: walk.canWalk && !this.isAnimating,
      summaryTag: this.buildHoverSummaryTag(room, cardId, preview, walk),
    });
  }

  private runPlayerSimAction(fn: () => SimAnimEvent[]): void {
    this.clearEndTurnWarning();
    const events = fn();
    this.invalidateTacticalCaches();
    if (events.length > 0) {
      this.enqueueAnimEvents(events);
    } else {
      sfx.playAlarm();
      this.onHudSync?.(this.sim, false);
    }
  }

  private clearEndTurnWarning(): void {
    if (this.endTurnWarnTimer) {
      this.endTurnWarnTimer.remove(false);
      this.endTurnWarnTimer = null;
    }
    if (Number.isFinite(this.endTurnWarnAtMs)) {
      this.endTurnWarnAtMs = -Infinity;
      this.onEndTurnWarning?.(null);
    }
  }

  // ==================== TURN CONTROLS & TURN-BY-TURN ANIMATION SEQUENCER ====================

  /**
   * End Turn. With AP still unspent the first press only warns (onEndTurnWarning);
   * a second press within END_TURN_CONFIRM_MS ends the turn anyway.
   */
  public requestEndSprint(): void {
    if (!this.canPlayerAct) return;
    const p = this.sim.player;
    const now = this.time.now;
    const confirming = now - this.endTurnWarnAtMs <= END_TURN_CONFIRM_MS;
    if (p && p.status === 'active' && p.ap > 0 && !confirming) {
      this.clearEndTurnWarning();
      this.endTurnWarnAtMs = now;
      sfx.playClick();
      this.onEndTurnWarning?.({ apLeft: p.ap, mpLeft: p.mp });
      this.endTurnWarnTimer = this.time.delayedCall(END_TURN_CONFIRM_MS, () => {
        this.endTurnWarnTimer = null;
        this.clearEndTurnWarning();
      });
      return;
    }
    this.clearEndTurnWarning();
    this.selectedHandUid = null;
    this.keyboardRoomId = null;
    this.onRoomQuickMenu?.(null);
    this.cashComboCounter = 0;
    sfx.playClick();

    // Freeze the water the player is looking at: the flood belongs to the ship phase beat.
    const held = new Map<string, number>();
    for (const r of this.sim.rooms) held.set(r.id, r.water);

    const events = this.sim.endPlayerTurn();
    this.invalidateTacticalCaches();
    if (events.length === 0) {
      this.onHudSync?.(this.sim, false);
      return;
    }
    this.heldWater = held;
    this.pendingEscapeIds.clear();
    for (const ev of events) {
      if (ev.type === 'chopper_escape') this.pendingEscapeIds.add(ev.managerId);
    }
    this.rivalPlaybackActive = true;
    this.onRivalPlaybackChange?.(true);
    this.enqueueAnimEvents(events);
  }

  public requestUndo(): void {
    if (!this.canPlayerAct || !this.sim.canUndo) return;
    this.selectedHandUid = null;
    this.clearEndTurnWarning();
    this.onRoomQuickMenu?.(null);
    if (this.sim.undoLastStep()) {
      sfx.playClick();
      this.invalidateTacticalCaches();
      this.syncVisualStateImmediately();
      this.syncHoverInspector();
      this.onHudSync?.(this.sim, false);
    }
  }

  /** Take back every un-committed move / Hustle of this turn. */
  public requestResetSprint(): void {
    if (!this.canPlayerAct) return;
    this.selectedHandUid = null;
    this.clearEndTurnWarning();
    this.onRoomQuickMenu?.(null);
    if (this.sim.resetCurrentSprint()) {
      sfx.playClick();
      this.invalidateTacticalCaches();
      this.syncVisualStateImmediately();
      this.syncHoverInspector();
      this.onHudSync?.(this.sim, false);
    }
  }

  public enqueueAnimEvents(events: SimAnimEvent[]): void {
    if (events.length === 0) {
      this.onHudSync?.(this.sim, false);
      return;
    }
    this.animQueue.push(...events);
    this.onHudSync?.(this.sim, true);
  }

  /**
   * Jump straight to the end of rival-turn / ship-phase playback: every actor and room snaps
   * to the simulation, the queue is flushed, and the HUD still gets the remaining ticker
   * lines, the final turn banner and any helicopter result it would otherwise have missed.
   */
  public skipRivalPlayback(): void {
    if (!this.sim || !this.rivalPlaybackActive) return;
    let lastBanner: TurnBannerState | null = null;
    for (const ev of this.animQueue) {
      if (ev.type === 'turn_end') {
        if (ev.logText && ev.managerId !== this.sim.playerId) {
          this.onTurnLogLine?.({ managerId: ev.managerId, round: ev.round, text: ev.logText });
        }
      } else if (ev.type === 'chopper_escape') {
        this.onHelipadShowdown?.(ev.managerId, ev.compK, ev.offerTitle, ev.outbidLosers ?? []);
      } else {
        lastBanner = this.bannerForEvent(ev) ?? lastBanner;
      }
    }
    this.animQueue = [];
    this.activeMoves = [];
    this.beatWaitTimer = 0;
    this.surgeTimer = 0;
    for (const v of this.visualActors.values()) {
      v.walking = false;
      v.climbing = false;
      v.swingTimer = 0;
    }
    if (lastBanner) this.onTurnBanner?.(lastBanner);
    this.finishPlayback();
  }

  /** Banner state for a turn-structure event (null for everything else). */
  private bannerForEvent(ev: SimAnimEvent): TurnBannerState | null {
    if (ev.type === 'turn_start') {
      return ev.isPlayer
        ? { kind: 'player_turn', round: ev.round, managerId: ev.managerId }
        : {
            kind: 'rival_turn',
            round: ev.round,
            managerId: ev.managerId,
            intentLabel: ev.intentLabel,
            rerouted: ev.rerouted,
          };
    }
    if (ev.type === 'ship_phase_start') return { kind: 'ship_phase', round: ev.round };
    if (ev.type === 'round_start') {
      return { kind: 'round_start', round: ev.round, turnOrder: [...ev.turnOrder] };
    }
    return null;
  }

  /** Rough 1x duration of one queued event, used to pace a rival's turn. */
  private estimateEventSeconds(ev: SimAnimEvent, from: { deck: number; x: number }): number {
    if (ev.type === 'move_step') {
      let total = 0;
      let cur = from;
      for (const wp of ev.waypoints) {
        total += this.moveSegmentSeconds(cur, wp);
        cur = wp;
      }
      return total;
    }
    if (ev.type === 'action_fx') return 0.44;
    if (ev.type === 'move') return 0.2;
    return 0;
  }

  private moveSegmentSeconds(
    from: { deck: number; x: number },
    to: { deck: number; x: number },
  ): number {
    const deckPx = this.getDeckPitchPx();
    const dist = Math.abs(to.x - from.x) + Math.abs(to.deck - from.deck) * deckPx;
    // ~300 px/s: a door hop is ~0.35 s, a one-deck climb ~0.4 s at 1x.
    return Math.max(0.16, Math.min(0.7, dist / 300));
  }

  /** Vertical distance between two deck floors, from the room grid. */
  private getDeckPitchPx(): number {
    const rooms = this.sim.rooms;
    const a = rooms.find((r) => r.deck === 1);
    const b = rooms.find((r) => r.deck === 2);
    return a && b ? Math.abs(a.y - b.y) : 124;
  }

  /**
   * A rival's turn is starting: work out how much there is to show before their turn_end and
   * squeeze it into about RIVAL_TURN_SECONDS. Returns false when there is nothing to show.
   */
  private beginRivalTurnPacing(managerId: ManagerId): boolean {
    let seconds = 0;
    let shown = 0;
    const v = this.visualActors.get(managerId);
    let cur = { deck: v?.deck ?? 1, x: v?.x ?? SHIP_ORIGIN_X };
    for (const ev of this.animQueue) {
      if (ev.type === 'turn_end' || ev.type === 'turn_start') break;
      seconds += this.estimateEventSeconds(ev, cur);
      if (ev.type === 'move_step' || ev.type === 'move') {
        const last = ev.waypoints[ev.waypoints.length - 1];
        if (last && ev.actorId === managerId) cur = last;
      }
      shown++;
    }
    const intro = 0.3;
    this.turnTimeScale = Math.max(1, Math.min(3, (seconds + intro) / RIVAL_TURN_SECONDS));
    return shown > 0;
  }

  private startActorMove(actorId: ManagerId, waypoints: Array<{ deck: number; x: number }>): void {
    const v = this.visualActors.get(actorId);
    if (!v || waypoints.length === 0) return;
    this.activeMoves.push({
      actorId,
      waypoints,
      segIdx: 0,
      segProgress: 0,
      fromDeck: v.deck,
      fromX: v.x,
      startDelay: 0,
    });
  }

  private spawnHopPoof(deck: number, x: number, color: number): void {
    const lx = x - SHIP_ORIGIN_X;
    const ly = this.getDeckFloorLocalY(deck, x) - 30;
    this.shockwaves.push({ x: lx, y: ly, startR: 4, endR: 30, color, life: 0, maxLife: 0.32 });
    for (let i = 0; i < 10; i++) {
      const ang = (i / 10) * Math.PI * 2;
      this.particles.push({
        x: lx,
        y: ly,
        vx: Math.cos(ang) * (30 + Math.random() * 40),
        vy: Math.sin(ang) * (30 + Math.random() * 40) - 12,
        gravity: 40,
        size: 2.5,
        color,
        coreColor: 0xffffff,
        alpha: 0.9,
        life: 0,
        maxLife: 0.34,
      });
    }
  }

  private stepAnimSequencer(dt: number): void {
    const speedMult = this.playbackSpeed;
    if (this.surgeTimer > 0) this.surgeTimer = Math.max(0, this.surgeTimer - dt * this.gameSpeed);

    if (this.activeMoves.length > 0) {
      for (let i = this.activeMoves.length - 1; i >= 0; i--) {
        const mv = this.activeMoves[i];
        const v = this.visualActors.get(mv.actorId);
        if (!v || mv.segIdx >= mv.waypoints.length) {
          if (v) {
            v.walking = false;
            v.climbing = false;
          }
          this.activeMoves.splice(i, 1);
          continue;
        }

        if (mv.startDelay > 0) {
          mv.startDelay = Math.max(0, mv.startDelay - dt * speedMult);
          continue;
        }

        const target = mv.waypoints[mv.segIdx];
        const isVerticalClimb =
          Math.abs(target.deck - mv.fromDeck) > 0.04 && Math.abs(target.x - mv.fromX) < 18;
        v.walking = true;
        v.climbing = isVerticalClimb;
        v.fidgetTimer = 0;

        // Ladders read as vertical legs, doors as horizontal ones: each waypoint is one straight segment.
        const segDur =
          this.moveSegmentSeconds({ deck: mv.fromDeck, x: mv.fromX }, target) / speedMult;
        mv.segProgress += dt / segDur;

        // Footstep dust puffs (or natural ocean-blue water splashes in flooded compartments!)
        if (!isVerticalClimb) {
          v.stepFxAccum += dt * speedMult;
          if (v.stepFxAccum >= 0.11) {
            v.stepFxAccum = 0;
            const footLx = v.x - SHIP_ORIGIN_X;
            const footLy = this.getDeckFloorLocalY(v.deck, v.x) - 2;
            const curRm = this.sim.getRoomAt(Math.round(v.deck), v.x);
            const wLvl = curRm ? (this.visualWater.get(curRm.id) ?? 0) : 0;
            if (curRm && curRm.deck < this.sim.maxDeck && wLvl >= 0.35) {
              for (const dir of [-1, 1]) {
                this.particles.push({
                  x: footLx + dir * 5,
                  y: footLy - 3,
                  vx: dir * (24 + Math.random() * 22),
                  vy: -34 - Math.random() * 20,
                  gravity: 175,
                  size: 2.5,
                  color: 0x38bdf8,
                  coreColor: 0xf0f9ff,
                  alpha: 0.92,
                  life: 0,
                  maxLife: 0.36,
                });
              }
            } else {
              this.particles.push({
                x: footLx + (Math.random() - 0.5) * 6,
                y: footLy,
                vx: (mv.fromX < target.x ? -1 : 1) * (12 + Math.random() * 14),
                vy: -8 - Math.random() * 8,
                gravity: -4,
                size: 2.5,
                color: 0xcbd5e1,
                alpha: 0.42,
                life: 0,
                maxLife: 0.28,
              });
            }
          }
        }

        if (mv.segProgress >= 1) {
          v.deck = target.deck;
          v.x = target.x;
          mv.segIdx += 1;
          mv.segProgress = 0;
          mv.fromDeck = v.deck;
          mv.fromX = v.x;
          if (mv.segIdx >= mv.waypoints.length) {
            v.walking = false;
            v.climbing = false;
            v.landSquashTimer = 0.2;
            this.activeMoves.splice(i, 1);
          }
        } else {
          // Gentle ease at start/end with steady constant stride through the middle
          const u = mv.segProgress;
          const eased = 0.72 * u + 0.28 * (u * u * (3 - 2 * u));
          v.x = mv.fromX + (target.x - mv.fromX) * eased;
          v.deck = mv.fromDeck + (target.deck - mv.fromDeck) * eased;
        }
      }
      return;
    }

    if (this.beatWaitTimer > 0) {
      this.beatWaitTimer = Math.max(0, this.beatWaitTimer - dt * speedMult);
      return;
    }

    if (this.animQueue.length === 0) return;

    const ev = this.animQueue.shift()!;
    const banner = this.bannerForEvent(ev);
    if (banner) this.onTurnBanner?.(banner);
    // Keep the HUD ticking through playback: one sync per turn-structure beat.
    if (banner || ev.type === 'turn_end') this.onHudSync?.(this.sim, true);

    if (ev.type === 'move_step') {
      // One room-to-room leg (door = horizontal, ladder = walk to the shaft then climb).
      this.startActorMove(ev.actorId, ev.waypoints);
      if (ev.travel === 'ladder_up' || ev.travel === 'ladder_down') sfx.playClick();
    } else if (ev.type === 'move') {
      // Instant relocation (VIP hop / bumped off the roof): poof out, poof in, no walking.
      const v = this.visualActors.get(ev.actorId);
      const dest = ev.waypoints[ev.waypoints.length - 1];
      if (v && dest) {
        const color = this.sim.managers[ev.actorId]?.color ?? 0xffffff;
        this.spawnHopPoof(v.deck, v.x, color);
        v.deck = dest.deck;
        v.x = dest.x;
        v.walking = false;
        v.climbing = false;
        v.landSquashTimer = 0.2;
        this.lastXMap.delete(ev.actorId);
        this.spawnHopPoof(dest.deck, dest.x, color);
        sfx.playClick();
        this.beatWaitTimer = 0.2;
      }
    } else if (ev.type === 'turn_start') {
      this.cashComboCounter = 0;
      if (ev.isPlayer) {
        // Control returns to the player: the queue normally drains right here.
        this.playbackActorId = null;
        this.turnTimeScale = 1;
      } else {
        this.playbackActorId = ev.managerId;
        const hasShow = this.beginRivalTurnPacing(ev.managerId);
        const v = this.visualActors.get(ev.managerId);
        if (hasShow && v) {
          if (ev.rerouted) {
            this.spawnPopText(
              v.x - SHIP_ORIGIN_X,
              this.getDeckFloorLocalY(v.deck, v.x) - MANAGER_HEIGHT_PX - 26,
              '↻ RE-ROUTING',
              '#fbbf24',
            );
          }
          // Short "it's their turn" beat so the spotlight and camera land before they move.
          this.beatWaitTimer = 0.3;
        }
        // Rivals with nothing to show fall straight through to their turn_end.
      }
    } else if (ev.type === 'turn_end') {
      if (ev.managerId !== this.sim.playerId) {
        if (ev.logText) {
          this.onTurnLogLine?.({ managerId: ev.managerId, round: ev.round, text: ev.logText });
        }
        if (this.playbackActorId === ev.managerId) this.playbackActorId = null;
      }
      this.turnTimeScale = 1;
    } else if (ev.type === 'ship_phase_start') {
      // Water surge: the sea shoulders into the lower decks, then the held water levels release.
      this.playbackActorId = null;
      this.turnTimeScale = 1;
      this.surgeTimer = 0.9;
      this.heldWater = null;
      sfx.playSplash();
      this.cameras.main.shake(180, 0.0026);
      for (const rm of this.sim.getWorkingRooms()) {
        if (rm.deck !== 1) continue;
        for (let i = 0; i < 6; i++) {
          this.particles.push({
            x: rm.x + 12 + Math.random() * (rm.width - 24) - SHIP_ORIGIN_X,
            y: rm.y + rm.height - 8 - SHIP_ORIGIN_Y,
            vx: (Math.random() - 0.5) * 40,
            vy: -60 - Math.random() * 50,
            gravity: 190,
            size: 3,
            color: 0x38bdf8,
            coreColor: 0xf0f9ff,
            alpha: 0.92,
            life: 0,
            maxLife: 0.5,
          });
        }
      }
      this.beatWaitTimer = 0.6;
    } else if (ev.type === 'round_start') {
      this.playbackActorId = null;
      this.beatWaitTimer = 0.5;
    } else if (ev.type === 'action_fx') {
      const v = this.visualActors.get(ev.actorId);
      const actDur = 0.72 / speedMult;
      const actRoom = this.sim.getRoomAt(ev.deck, ev.x);
      if (v) {
        v.swingTimer = actDur;
        v.actionDuration = actDur;
        v.actionKind = ev.fxKind;
        // Turn character toward the room's machinery / breach slot when performing an action!
        if (actRoom && actRoom.deck < this.sim.maxDeck) {
          const hazardX = actRoom.x + getRoomBays(actRoom).crisis;
          this.facingLeftMap.set(ev.actorId, v.x > hazardX + 8);
        }
      }
      if (actRoom) {
        if (ev.fxKind === 'whistleblow') {
          this.roomScanTimers.set(actRoom.id, 0.78 / speedMult);
        } else if (ev.fxKind === 'fix' || ev.fxKind === 'splash') {
          this.roomDrainTimers.set(actRoom.id, 0.85 / speedMult);
        }
        // A fix that plays during rival turns shows its drain now instead of waiting for the ship phase.
        const held = this.heldWater?.get(actRoom.id);
        if (held !== undefined && actRoom.water < held) this.heldWater!.set(actRoom.id, actRoom.water);
      }

      const lx = ev.x - SHIP_ORIGIN_X;
      const ly = this.getDeckFloorLocalY(ev.deck, ev.x) - 36;
      this.spawnActionBurst(lx, ly, ev.fxKind);
      this.spawnPopText(lx, ly - 16, ev.popText, ev.popColor);

      const isPlayerActor = ev.actorId === this.sim.playerId;
      if (isPlayerActor && ev.rewardChip) {
        this.spawnArcToken(
          lx,
          ly - 18,
          0,
          -272,
          ev.rewardChip.kind,
          ev.rewardChip.label,
          ev.relicPing,
        );
        if (ev.fxKind === 'vest') {
          sfx.playVestBell();
        } else if (ev.rewardChip.kind === 'stamp') {
          sfx.playStampSlam(this.sim.getBadgeCount(this.sim.playerId));
        } else if (ev.rewardChip.kind === 'mult') {
          sfx.playMultUp(this.sim.player.mult);
        } else {
          this.cashComboCounter++;
          sfx.playCashChip(this.cashComboCounter);
        }
      } else {
        if (ev.fxKind === 'fix') sfx.playFix();
        else if (ev.fxKind === 'grift' || ev.fxKind === 'whistleblow') sfx.playGrift();
        else if (ev.fxKind === 'splash') sfx.playSplash();
        else sfx.playClick();
      }

      this.cameras.main.shake(65, ev.fxKind === 'splash' || ev.fxKind === 'shutter' ? 0.002 : 0.0009);
      // Hustle (and other chip-less player pops) should not hold up the player's next click.
      const quickPop = isPlayerActor && !ev.rewardChip && ev.fxKind === 'vest';
      this.beatWaitTimer = quickPop ? 0.2 : isPlayerActor ? 0.56 : 0.44;
    } else if (ev.type === 'leak_tick_batch') {
      this.heldWater = null;
      // Shoot crisp ocean-blue water droplets from each room's breach straight into its 4-LED meter!
      for (const tick of ev.ticks) {
        const room = this.sim.rooms.find((r) => r.id === tick.roomId);
        if (!room) continue;
        const sx = tick.x - SHIP_ORIGIN_X;
        const sy = room.y + room.height - 32 - SHIP_ORIGIN_Y;
        const ex = room.x + room.width - 34 - SHIP_ORIGIN_X;
        const ey = room.y + 12 - SHIP_ORIGIN_Y;
        this.spawnArcToken(sx, sy, ex, ey, 'water_drop', `${tick.deltaWater >= 0 ? '+' : ''}${tick.deltaWater}🌊`);
      }
      sfx.playSplash();
      this.beatWaitTimer = 0.52;
    } else if (ev.type === 'explosion') {
      this.heldWater = null;
      const lx = ev.x - SHIP_ORIGIN_X;
      const ly = this.getDeckFloorLocalY(ev.deck, ev.x) - 28;
      this.spawnActionBurst(lx, ly, 'splash');
      this.spawnPopText(lx, ly - 20, ev.label, '#f43f5e');
      sfx.playSplash();
      this.cameras.main.shake(150, 0.0038);
      this.beatWaitTimer = 0.48;
    } else if (ev.type === 'chopper_escape') {
      this.onHelipadShowdown?.(
        ev.managerId,
        ev.compK,
        ev.offerTitle,
        ev.outbidLosers ?? [],
      );
      this.pendingEscapeIds.delete(ev.managerId);
      const padX = this.getHelipadCenterX();
      const lx = padX - SHIP_ORIGIN_X;
      const ly = this.getDeckFloorLocalY(this.sim.maxDeck, padX) - 56;
      this.spawnActionBurst(lx, ly, 'vest');
      this.spawnPopText(
        lx,
        ly - 22,
        `🚁 ${RIVAL_PROFILES[ev.managerId].name.toUpperCase()} WON SEAT ($${ev.compK}K)!`,
        '#4ade80',
      );
      sfx.playEscapeChime();
      this.beatWaitTimer = 0.75;
    }
  }

  private stepSmoothWaterAndSwings(dt: number): void {
    const waterLerp = Math.min(1, dt * 4.8 * Math.sqrt(this.gameSpeed));
    for (const r of this.sim.rooms) {
      const target = this.shownWater(r);
      const cur = this.visualWater.get(r.id) ?? target;
      const next = cur + (target - cur) * waterLerp;
      this.visualWater.set(r.id, next);
    }
    this.visualTiltDeg += (this.sim.shipTiltDeg - this.visualTiltDeg) * Math.min(1, dt * 4.2);

    for (const [rmId, tm] of this.roomScanTimers.entries()) {
      const nx = tm - dt;
      if (nx <= 0) this.roomScanTimers.delete(rmId);
      else this.roomScanTimers.set(rmId, nx);
    }
    for (const [rmId, tm] of this.roomDrainTimers.entries()) {
      const nx = tm - dt;
      if (nx <= 0) this.roomDrainTimers.delete(rmId);
      else this.roomDrainTimers.set(rmId, nx);
    }

    for (const [id, v] of this.visualActors.entries()) {
      const m = this.sim.managers[id];
      if (!m || m.status === 'escaped') continue;

      if (v.swingTimer > 0) v.swingTimer = Math.max(0, v.swingTimer - dt);
      if (v.landSquashTimer > 0) v.landSquashTimer = Math.max(0, v.landSquashTimer - dt);

      const curRm = this.sim.getRoomAt(Math.round(v.deck), v.x);
      const roomWater = curRm ? (this.visualWater.get(curRm.id) ?? curRm.water) : 0;
      const onHotHelipad =
        curRm?.id === 'helipad' && this.sim.helicopter.phase === 'hovering';

      // Adaptive breathing cadence: calm 2.3s cycle -> brisk in rising water -> tense rapid in critical flood!
      const breathSpeed =
        roomWater >= 3 ? 5.4 : onHotHelipad ? 4.4 : roomWater >= 1.8 ? 3.5 : 2.65;
      v.breathPhase = (v.breathPhase + dt * breathSpeed) % IDLE_BREATHE_SEQ.length;

      // Natural desynchronized eye blinks (with occasional double-blink!)
      if (v.blinkTimer > 0) {
        v.blinkTimer = Math.max(0, v.blinkTimer - dt);
      } else {
        v.nextBlinkIn -= dt;
        if (v.nextBlinkIn <= 0) {
          v.blinkTimer = 0.13;
          if (v.queuedDoubleBlink) {
            v.queuedDoubleBlink = false;
            v.nextBlinkIn = 2.6 + Math.random() * 2.5;
          } else if (Math.random() < 0.24) {
            v.queuedDoubleBlink = true;
            v.nextBlinkIn = 0.16;
          } else {
            v.nextBlinkIn = 2.5 + Math.random() * 2.6;
          }
        }
      }

      // Signature character prop fidgets while standing idle (mug sip, phone check, finger-gun, wrench heft)
      if (!v.walking && v.swingTimer <= 0) {
        if (v.fidgetTimer > 0) {
          v.fidgetTimer = Math.max(0, v.fidgetTimer - dt);
          if (!v.fidgetSparked && v.fidgetTimer <= 0.56) {
            v.fidgetSparked = true;
            this.spawnCharacterFidgetMicroFx(id, v);
          }
        } else {
          v.nextFidgetIn -= dt;
          if (v.nextFidgetIn <= 0) {
            v.fidgetTimer = 0.86;
            v.fidgetSparked = false;
            v.nextFidgetIn = 4.6 + Math.random() * 3.8;
          }
        }
      } else {
        v.fidgetTimer = 0;
      }

      // Panic sweat droplets when standing inside a 3/4 or 4/4 critical flooded compartment!
      if (!v.walking && curRm && curRm.deck < this.sim.maxDeck && roomWater >= 2.85) {
        v.sweatAccum += dt;
        if (v.sweatAccum >= 0.62) {
          v.sweatAccum = 0;
          const flipSign = this.facingLeftMap.get(id) ? -1 : 1;
          const floorY = this.getDeckFloorLocalY(v.deck, v.x);
          this.particles.push({
            x: v.x - SHIP_ORIGIN_X - flipSign * 6,
            y: floorY - MANAGER_HEIGHT_PX + 10,
            vx: -flipSign * (14 + Math.random() * 12),
            vy: -24 - Math.random() * 12,
            gravity: 135,
            size: 2.5,
            color: 0x7dd3fc,
            coreColor: 0xffffff,
            alpha: 0.92,
            life: 0,
            maxLife: 0.42,
          });
        }
      }
    }
  }

  private spawnCharacterFidgetMicroFx(id: ManagerId, v: VisualActorPos): void {
    const mx = v.x - SHIP_ORIGIN_X;
    const floorY = this.getDeckFloorLocalY(v.deck, v.x);
    const mgrH = id === 'brian' ? MANAGER_HEIGHT_TALL_PX : MANAGER_HEIGHT_PX;
    const flipSign = this.facingLeftMap.get(id) ? -1 : 1;

    if (id === 'justin') {
      // Extra hot coffee steam puffs on sip
      for (let i = 0; i < 3; i++) {
        this.particles.push({
          x: mx + flipSign * 4 + (Math.random() - 0.5) * 4,
          y: floorY - mgrH * 0.62,
          vx: (Math.random() - 0.5) * 8,
          vy: -16 - Math.random() * 10,
          gravity: -6,
          size: 2.5,
          color: 0xfef3c7,
          alpha: 0.72,
          life: 0,
          maxLife: 0.55,
        });
      }
    } else if (id === 'brian') {
      // Cyan smartphone notification / selfie flash sparkle
      for (let i = 0; i < 3; i++) {
        this.particles.push({
          x: mx + flipSign * 8 + (Math.random() - 0.5) * 5,
          y: floorY - mgrH * 0.62,
          vx: flipSign * (6 + Math.random() * 14),
          vy: -18 - Math.random() * 14,
          gravity: -4,
          size: 2.5,
          color: i === 0 ? 0xfde047 : 0x38bdf8,
          coreColor: 0xffffff,
          alpha: 0.92,
          life: 0,
          maxLife: 0.46,
        });
      }
    } else if (id === 'michael') {
      // Gold 10x pitch sparkle at pointing fingertip
      for (let i = 0; i < 3; i++) {
        this.particles.push({
          x: mx + flipSign * 17 + (Math.random() - 0.5) * 4,
          y: floorY - mgrH * 0.67,
          vx: flipSign * (10 + Math.random() * 16),
          vy: -16 - Math.random() * 14,
          gravity: 24,
          size: 2.5,
          color: 0xfde047,
          coreColor: 0xffffff,
          alpha: 0.95,
          life: 0,
          maxLife: 0.44,
        });
      }
    } else if (id === 'travis') {
      // Crisp metallic brass wrench gleam
      for (let i = 0; i < 2; i++) {
        this.particles.push({
          x: mx - flipSign * 2 + (Math.random() - 0.5) * 5,
          y: floorY - mgrH * 0.44,
          vx: (Math.random() - 0.5) * 14,
          vy: -14 - Math.random() * 10,
          gravity: 18,
          size: 2.5,
          color: 0xfef08a,
          coreColor: 0xffffff,
          alpha: 0.9,
          life: 0,
          maxLife: 0.36,
        });
      }
    }
  }

  // ==================== TACTICAL CARD TARGET HIGHLIGHTS ====================

  private renderTacticalOverlays(t: number): void {
    const og = this.tacticalOverlayGraphics;
    og.clear();
    if (!this.sim) return;

    const pulse = 0.55 + 0.45 * Math.abs(Math.sin(t * 5.2));
    const usedTargetLabels = new Set<string>();
    const hoveredRm = this.hoveredShipPoint?.room ?? null;
    const player = this.sim.player;
    const playerCanAct = this.canPlayerAct && Boolean(player) && player.status === 'active';

    // 0. Ship-phase water surge: a bright crest sweeps up through the floodable decks.
    if (this.surgeTimer > 0) {
      const prog = 1 - this.surgeTimer / 0.9;
      const working = this.sim.getWorkingRooms();
      if (working.length > 0) {
        const botY = Math.max(...working.map((r) => r.y + r.height)) - SHIP_ORIGIN_Y;
        const topY = Math.min(...working.map((r) => r.y)) - SHIP_ORIGIN_Y;
        const crestY = botY - (botY - topY) * Math.min(1, prog * 1.15);
        const fade = Math.sin(Math.min(1, prog) * Math.PI);
        const left = SHIP_LEFT_X - SHIP_ORIGIN_X;
        const width = SHIP_RIGHT_X - SHIP_LEFT_X;
        og.fillStyle(0x0ea5e9, 0.16 * fade);
        og.fillRect(left, crestY, width, Math.max(0, botY - crestY));
        for (let wx = left; wx < left + width; wx += 6) {
          const lift = Math.round(Math.sin(wx * 0.05 + t * 9) * 3);
          og.fillStyle(0x38bdf8, 0.7 * fade);
          og.fillRect(wx, crestY + lift, 6, 4);
          og.fillStyle(0xf0f9ff, 0.85 * fade);
          og.fillRect(wx, crestY + lift - 2, 6, 2);
        }
      }
    }

    // 1. Rival intent: a faint line from each rival to the room they have announced
    //    (bright with the full route while you hover them). Hidden while turns play back.
    if (!this.rivalPlaybackActive && this.sim.outcome === 'ongoing') {
      for (const id of this.sim.activeManagerIds) {
        const m = this.sim.managers[id];
        const tele = this.sim.rivalTelegraphs[id];
        if (!m || m.isPlayer || m.status !== 'active' || !tele) continue;
        const target = this.sim.getRoom(tele.targetRoomId);
        if (!target) continue;
        const v = this.visualActors.get(id);
        const fromDeck = v?.deck ?? m.deck;
        const fromX = v?.x ?? m.x;
        if (this.hoveredRivalId === id) {
          this.drawWaypointChain(og, { deck: fromDeck, x: fromX }, tele.waypoints, m.color, 0.95);
        } else if (target.id !== m.roomId) {
          const sx = fromX - SHIP_ORIGIN_X;
          const sy = this.getDeckFloorLocalY(fromDeck, fromX) - MANAGER_HEIGHT_PX * 0.5;
          const ex = target.x + target.width * 0.5 - SHIP_ORIGIN_X;
          const ey = target.y + target.height * 0.5 - SHIP_ORIGIN_Y;
          this.drawDashedLine(og, sx, sy, ex, ey, 5, 7, 1.4, m.color, tele.reachableThisTurn ? 0.34 : 0.18);
          og.fillStyle(m.color, tele.reachableThisTurn ? 0.5 : 0.28);
          og.fillRect(Math.round(ex) - 3, Math.round(ey) - 3, 6, 6);
        }
      }
    }

    // 2. Active-turn spotlight while a rival's turn plays back.
    if (this.playbackActorId) {
      const v = this.visualActors.get(this.playbackActorId);
      const m = this.sim.managers[this.playbackActorId];
      if (v && m) {
        const sx = v.x - SHIP_ORIGIN_X;
        const sy = this.getDeckFloorLocalY(v.deck, v.x) - 1;
        const beat = 0.7 + 0.3 * Math.sin(t * 9);
        og.lineStyle(3, 0xffffff, 0.9 * beat);
        og.strokeEllipse(sx, sy, 52, 13);
        og.lineStyle(2, m.color, 1);
        og.strokeEllipse(sx, sy, 44, 10);
        og.fillStyle(m.color, 0.2 * beat);
        og.fillEllipse(sx, sy, 44, 10);
      }
    }

    const activeCardId = this.getActivePreviewCardId();
    if (playerCanAct && activeCardId) {
      // 3. Card targeting: solid gold = playable from here, dashed gold "+N MP" = walk into range first.
      const previews = this.getCardPreviews(activeCardId);
      const def = DECK_CARD_CATALOG[activeCardId];
      const catColor = CATEGORY_COLORS[def.category];
      const isPinnedSelection = Boolean(this.selectedHandUid);

      const activeUid = this.draggingHandUid ?? this.hoveredHandUid ?? this.selectedHandUid;
      const activeSlotIdx = Math.max(
        0,
        this.sim.playerHand.findIndex((c) => c.uid === activeUid),
      );
      const isPlayable = (roomId: string | null | undefined): boolean =>
        Boolean(roomId && (previews[roomId]?.valid || previews[roomId]?.validAfterMove));
      const bestRoomId = this.sim.getBestTargetForCard(activeCardId);
      const arcTargetRoomId = isPlayable(hoveredRm?.id)
        ? hoveredRm!.id
        : isPlayable(bestRoomId)
          ? bestRoomId
          : null;

      for (const room of this.sim.rooms) {
        const pv = previews[room.id];
        const rx = room.x - SHIP_ORIGIN_X;
        const ry = room.y - SHIP_ORIGIN_Y;

        if (!pv || (!pv.valid && !pv.validAfterMove)) {
          og.fillStyle(0x020617, isPinnedSelection ? 0.42 : 0.18);
          og.fillRect(rx + 2, ry + 2, room.width - 4, room.height - 4);
          continue;
        }

        const isHoveredRoom = hoveredRm?.id === room.id;
        const frameAlpha = isHoveredRoom ? 1 : 0.78 + 0.22 * pulse;
        if (pv.valid) {
          og.lineStyle(isHoveredRoom ? 3.5 : 2.6, isHoveredRoom ? 0xffffff : COL_GOLD, frameAlpha);
          og.strokeRect(rx + 3, ry + 3, room.width - 6, room.height - 6);
          og.fillStyle(catColor, isHoveredRoom ? 0.18 : 0.08);
          og.fillRect(rx + 3, ry + 3, room.width - 6, room.height - 6);
          const inset = isHoveredRoom ? 5 : 6 + Math.round(pulse * 2);
          this.drawCornerBrackets(
            og,
            rx + inset,
            ry + inset,
            room.width - inset * 2,
            room.height - inset * 2,
            12,
            isHoveredRoom ? 0xfef08a : catColor,
            0.95,
          );
        } else {
          this.drawDashedRect(
            og,
            rx + 3,
            ry + 3,
            room.width - 6,
            room.height - 6,
            9,
            6,
            isHoveredRoom ? 3 : 2.2,
            isHoveredRoom ? 0xffffff : COL_GOLD,
            frameAlpha,
            t * 14,
          );
          og.fillStyle(COL_GOLD, isHoveredRoom ? 0.1 : 0.04);
          og.fillRect(rx + 3, ry + 3, room.width - 6, room.height - 6);
          this.drawLabel(
            `ovl_walk_${room.id}`,
            rx + room.width * 0.5,
            ry + 30,
            `+${pv.mpCost} MP`,
            '#fde047',
            '9px',
            usedTargetLabels,
          );
        }

        const drainDelta = pv.waterBefore - pv.waterAfter;
        const apBit = pv.totalApCost >= 2 ? ` (${pv.totalApCost} AP)` : '';
        const pillText =
          room.deck < this.sim.maxDeck && drainDelta !== 0
            ? `💧 ${pv.waterBefore}→${pv.waterAfter} • ${pv.rewardText}${apBit}`
            : `${pv.rewardText}${apBit}`;

        this.drawLabel(
          `ovl_target_${room.id}`,
          rx + room.width * 0.5,
          ry + room.height * 0.52,
          pillText,
          isHoveredRoom ? '#ffffff' : '#fef08a',
          '8.5px',
          usedTargetLabels,
        );

        if (arcTargetRoomId === room.id) {
          const fromCardConsole = Boolean(this.hoveredHandUid) && !this.draggingHandUid;
          const vPlayer = this.visualActors.get(this.sim.playerId);
          const sx = fromCardConsole
            ? -115 + activeSlotIdx * 115
            : vPlayer
              ? vPlayer.x - SHIP_ORIGIN_X
              : 0;
          const sy = fromCardConsole
            ? Math.max(...this.sim.rooms.map((r) => r.y + r.height)) - SHIP_ORIGIN_Y + 38
            : vPlayer
              ? this.getDeckFloorLocalY(vPlayer.deck, vPlayer.x) - 36
              : 0;
          this.drawBezierTargetingTether(
            og,
            sx,
            sy,
            rx + room.width * 0.5,
            ry + room.height * 0.52,
            catColor,
            t,
          );
        }
      }

      // The walk a "+N MP" play would make, drawn as footsteps to the approach room.
      const hoverPv = hoveredRm ? previews[hoveredRm.id] : undefined;
      if (hoverPv?.validAfterMove && hoverPv.approachRoomId !== player.roomId) {
        this.drawFootstepPath(og, this.getPlayerPath(hoverPv.approachRoomId), t, usedTargetLabels);
      }
    } else if (playerCanAct) {
      // 4. Move range: cyan = reachable with the MP on hand (boot badge shows the cost),
      //    dashed = only by Hustling, dimmed = not this turn.
      const reach = this.getReachMap();
      for (const room of this.sim.rooms) {
        const rx = room.x - SHIP_ORIGIN_X;
        const ry = room.y - SHIP_ORIGIN_Y;
        const isHoveredRoom = hoveredRm?.id === room.id;
        if (room.id === player.roomId) continue;
        const rr = reach.get(room.id);
        if (!rr) {
          og.fillStyle(0x020617, 0.34);
          og.fillRect(rx + 2, ry + 2, room.width - 4, room.height - 4);
          continue;
        }
        const badgeY = ry + room.height - 15;
        if (rr.inBudget) {
          og.fillStyle(COL_CYAN, isHoveredRoom ? 0.16 : 0.07 + 0.03 * pulse);
          og.fillRect(rx + 3, ry + 3, room.width - 6, room.height - 6);
          og.lineStyle(1.6, COL_CYAN, isHoveredRoom ? 0.95 : 0.5);
          og.strokeRect(rx + 3, ry + 3, room.width - 6, room.height - 6);
          this.drawLabel(
            `ovl_mp_${room.id}`,
            rx + 8,
            badgeY,
            `🥾 ${rr.mpCost}`,
            '#a5f3fc',
            '8.5px',
            usedTargetLabels,
            0,
          );
        } else {
          this.drawDashedRect(
            og,
            rx + 3,
            ry + 3,
            room.width - 6,
            room.height - 6,
            8,
            6,
            1.8,
            COL_CYAN,
            isHoveredRoom ? 0.95 : 0.6,
            0,
          );
          this.drawLabel(
            `ovl_mp_${room.id}`,
            rx + 8,
            badgeY,
            `🥾 ${rr.mpCost} · HUSTLE ×${rr.hustlesNeeded}`,
            '#7dd3fc',
            '8px',
            usedTargetLabels,
            0,
          );
        }
      }

      // 5. Hovered room: crisp frame + dotted golden footsteps along the real route.
      if (hoveredRm) {
        const rx = hoveredRm.x - SHIP_ORIGIN_X;
        const ry = hoveredRm.y - SHIP_ORIGIN_Y;
        og.lineStyle(2.4, 0xfef08a, 0.92);
        og.strokeRect(rx + 2, ry + 2, hoveredRm.width - 4, hoveredRm.height - 4);
        this.drawCornerBrackets(og, rx + 6, ry + 6, hoveredRm.width - 12, hoveredRm.height - 12, 10, 0x38bdf8, 0.9);
        if (hoveredRm.id !== player.roomId) {
          this.drawFootstepPath(og, this.getPlayerPath(hoveredRm.id), t, usedTargetLabels);
        }
      }
    }

    for (const [key, lb] of this.labelPool.entries()) {
      if (key.startsWith('ovl_') && !usedTargetLabels.has(key)) {
        lb.setVisible(false);
      }
    }
  }

  private drawDashedLine(
    g: Phaser.GameObjects.Graphics,
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    dash: number,
    gap: number,
    width: number,
    color: number,
    alpha: number,
    phase = 0,
  ): void {
    const len = Phaser.Math.Distance.Between(x0, y0, x1, y1);
    if (len < 1) return;
    const ux = (x1 - x0) / len;
    const uy = (y1 - y0) / len;
    const period = dash + gap;
    g.lineStyle(width, color, alpha);
    for (let d = -(((phase % period) + period) % period); d < len; d += period) {
      const a = Math.max(0, d);
      const b = Math.min(len, d + dash);
      if (b <= a) continue;
      g.lineBetween(x0 + ux * a, y0 + uy * a, x0 + ux * b, y0 + uy * b);
    }
  }

  private drawDashedRect(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    w: number,
    h: number,
    dash: number,
    gap: number,
    width: number,
    color: number,
    alpha: number,
    phase: number,
  ): void {
    this.drawDashedLine(g, x, y, x + w, y, dash, gap, width, color, alpha, phase);
    this.drawDashedLine(g, x + w, y, x + w, y + h, dash, gap, width, color, alpha, phase);
    this.drawDashedLine(g, x + w, y + h, x, y + h, dash, gap, width, color, alpha, phase);
    this.drawDashedLine(g, x, y + h, x, y, dash, gap, width, color, alpha, phase);
  }

  /**
   * Dotted golden footsteps along the player's real route (doors horizontal, ladders vertical),
   * with each leg's MP cost. Legs the player cannot pay for with the MP on hand are drawn faded.
   */
  private drawFootstepPath(
    g: Phaser.GameObjects.Graphics,
    path: PathResult,
    t: number,
    usedLabels: Set<string>,
  ): void {
    if (!path.reachable || path.blocked || path.segments.length === 0) return;
    const p = this.sim.player;
    const vPlayer = this.visualActors.get(this.sim.playerId);
    let cur = { deck: vPlayer?.deck ?? p.deck, x: vPlayer?.x ?? p.x };
    let mpLeft = p.mp;
    let dotIdx = 0;
    const march = Math.floor(t * 6);

    path.segments.forEach((seg, segIdx) => {
      mpLeft -= seg.mpCost;
      const affordable = mpLeft >= 0;
      const alpha = affordable ? 0.95 : 0.4;
      const segStart = cur;
      for (const wp of seg.waypoints) {
        const x0 = cur.x - SHIP_ORIGIN_X;
        const y0 = this.getDeckFloorLocalY(cur.deck, cur.x) - 4;
        const x1 = wp.x - SHIP_ORIGIN_X;
        const y1 = this.getDeckFloorLocalY(wp.deck, wp.x) - 4;
        const len = Phaser.Math.Distance.Between(x0, y0, x1, y1);
        const steps = Math.max(1, Math.round(len / 9));
        const vertical = Math.abs(x1 - x0) < 2;
        for (let s = 1; s <= steps; s++) {
          const u = s / steps;
          const px = Math.round(x0 + (x1 - x0) * u);
          const py = Math.round(y0 + (y1 - y0) * u);
          // Alternate left/right foot; a marching highlight runs along the trail.
          const side = dotIdx % 2 === 0 ? -1 : 1;
          const lit = (dotIdx + march) % 5 === 0;
          const ox = vertical ? side * 3 : 0;
          const oy = vertical ? 0 : side * 2;
          g.fillStyle(0x451a03, alpha * 0.85);
          g.fillRect(px + ox - 2, py + oy - 2, 5, 4);
          g.fillStyle(lit ? 0xfffbeb : COL_GOLD, alpha);
          g.fillRect(px + ox - 1, py + oy - 1, 3, 2);
          dotIdx++;
        }
        cur = wp;
      }
      if (seg.travel === 'walk') return;
      // Cost tag at the crossing: mid-shaft for ladders, at the doorway for doors.
      const first = seg.waypoints[0];
      const lastWp = seg.waypoints[seg.waypoints.length - 1];
      const isLadder = seg.travel !== 'door';
      const doorX = first.x + (first.x >= segStart.x ? -14 : 14);
      const tagX = (isLadder ? first.x + 20 : doorX) - SHIP_ORIGIN_X;
      const tagY = isLadder
        ? (this.getDeckFloorLocalY(first.deck, first.x) + this.getDeckFloorLocalY(lastWp.deck, lastWp.x)) * 0.5 - 6
        : this.getDeckFloorLocalY(first.deck, first.x) - 18;
      const wadeBit = seg.wadeCost > 0 ? ' 🌊' : '';
      this.drawLabel(
        `ovl_path_${segIdx}`,
        tagX,
        tagY,
        `${seg.mpCost}${wadeBit}`,
        affordable ? '#fde047' : '#fca5a5',
        '8px',
        usedLabels,
      );
    });

    // Total at the destination end of the trail.
    const endX = cur.x - SHIP_ORIGIN_X;
    const endY = this.getDeckFloorLocalY(cur.deck, cur.x) - 4;
    g.lineStyle(2, COL_GOLD, 0.95);
    g.strokeCircle(endX, endY, 6 + Math.sin(t * 7) * 1.5);
    this.drawLabel(
      'ovl_path_total',
      endX,
      endY - MANAGER_HEIGHT_PX - 12,
      path.mpCost > p.mp ? `${path.mpCost} MP (have ${p.mp})` : `${path.mpCost} MP`,
      path.mpCost > p.mp ? '#fca5a5' : '#fde047',
      '9px',
      usedLabels,
    );
  }

  private drawCornerBrackets(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    w: number,
    h: number,
    len: number,
    color: number,
    alpha: number,
  ): void {
    g.lineStyle(2, color, alpha);
    g.lineBetween(x, y, x + len, y);
    g.lineBetween(x, y, x, y + len);
    g.lineBetween(x + w, y, x + w - len, y);
    g.lineBetween(x + w, y, x + w, y + len);
    g.lineBetween(x, y + h, x + len, y + h);
    g.lineBetween(x, y + h, x, y + h - len);
    g.lineBetween(x + w, y + h, x + w - len, y + h);
    g.lineBetween(x + w, y + h, x + w, y + h - len);
  }

  private drawBezierTargetingTether(
    g: Phaser.GameObjects.Graphics,
    sx: number,
    sy: number,
    ex: number,
    ey: number,
    color: number,
    t: number,
  ): void {
    const cx = (sx + ex) * 0.5 + (ex - sx) * 0.16;
    const cy = Math.min(sy, ey) - 48;
    const dots = 22;
    const phase = (t * 2.4) % 1;

    for (let i = 0; i <= dots; i++) {
      const u = Math.min(1, (i + phase) / (dots + 1));
      const inv = 1 - u;
      const px = inv * inv * sx + 2 * inv * u * cx + u * u * ex;
      const py = inv * inv * sy + 2 * inv * u * cy + u * u * ey;
      const r = i === dots ? 4.5 : 2.6;
      g.fillStyle(0xffffff, 0.9);
      g.fillCircle(px, py, r * 0.55);
      g.fillStyle(color, 0.88);
      g.fillCircle(px, py, r);
    }

    // Target bullseye ring on destination room
    const ringR = 9 + Math.sin(t * 7) * 2;
    g.lineStyle(2.2, color, 0.95);
    g.strokeCircle(ex, ey, ringR);
    g.fillStyle(0xffffff, 0.95);
    g.fillCircle(ex, ey, 3);
  }

  private drawWaypointChain(
    g: Phaser.GameObjects.Graphics,
    start: { deck: number; x: number },
    waypoints: Array<{ deck: number; x: number }>,
    color: number,
    alpha: number,
  ): void {
    let prevX = start.x - SHIP_ORIGIN_X;
    let prevY = this.getDeckFloorLocalY(start.deck, start.x) - 24;

    g.lineStyle(2.5, color, alpha);
    for (const wp of waypoints) {
      const nx = wp.x - SHIP_ORIGIN_X;
      const ny = this.getDeckFloorLocalY(wp.deck, wp.x) - 24;
      const dist = Phaser.Math.Distance.Between(prevX, prevY, nx, ny);
      const steps = Math.max(2, Math.floor(dist / 10));
      for (let s = 0; s < steps; s += 2) {
        const t0 = s / steps;
        const t1 = Math.min(1, (s + 1) / steps);
        g.lineBetween(
          prevX + (nx - prevX) * t0,
          prevY + (ny - prevY) * t0,
          prevX + (nx - prevX) * t1,
          prevY + (ny - prevY) * t1,
        );
      }
      g.fillStyle(0x090d16, 0.9);
      g.fillCircle(nx, ny, 4.5);
      g.fillStyle(color, alpha);
      g.fillCircle(nx, ny, 3.2);
      prevX = nx;
      prevY = ny;
    }
    g.fillStyle(color, alpha);
    g.fillCircle(prevX, prevY, 5.5);
  }

  // ==================== FLYING TOKENS, PARTICLES & POP TEXTS ====================

  private spawnArcToken(
    startX: number,
    startY: number,
    endX: number,
    endY: number,
    kind: 'cash' | 'mult' | 'stamp' | 'water_drop',
    label: string,
    relicPing?: PerkId,
  ): void {
    const bgCol =
      kind === 'water_drop'
        ? 0x0284c7
        : kind === 'mult'
          ? 0x059669
          : kind === 'stamp'
            ? 0x0284c7
            : 0xb45309;
    const strokeCol =
      kind === 'water_drop'
        ? 0xbae6fd
        : kind === 'mult'
          ? 0x6ee7b7
          : kind === 'stamp'
            ? 0xfde047
            : 0xfef08a;

    const pill = this.add
      .rectangle(0, 0, Math.max(54, label.length * 6.8 + 14), 20, bgCol, 0.98)
      .setStrokeStyle(1.8, strokeCol);
    const txt = this.add
      .text(0, 0, label, {
        fontFamily: 'JetBrains Mono, monospace',
        fontSize: '9px',
        fontStyle: 'bold',
        color: '#ffffff',
      })
      .setOrigin(0.5);

    const cont = this.add.container(startX, startY, [pill, txt]);
    this.chipLayer.add(cont);

    this.arcTokens.push({
      startX,
      startY,
      ctrlX: (startX + endX) * 0.5,
      ctrlY: Math.min(startY, endY) - (kind === 'water_drop' ? 26 : 44),
      endX,
      endY,
      progress: 0,
      duration: (kind === 'water_drop' ? 0.48 : 0.62) / Math.sqrt(this.gameSpeed),
      kind,
      relicPing,
      container: cont,
    });
  }

  private stepAmbientEmitters(dt: number): void {
    // Billowing volumetric pixel-art steam plumes trailing windward from both funnels!
    this.funnelPuffAccum += dt;
    if (this.funnelPuffAccum >= 0.23 && this.textures.exists('tex_funnel_puff_0')) {
      this.funnelPuffAccum = 0;
      const roofY = this.getFunnelRoofLocalY();
      for (const fx of this.getFunnelLocalXs().map((x) => x + 2)) {
        const img = this.add
          .image(fx, roofY - 56, 'tex_funnel_puff_0')
          .setOrigin(0.5, 0.5)
          .setScale(0.75)
          .setAlpha(0.88);
        this.smokeLayer.add(img);
        this.funnelPuffs.push({
          x: fx + (Math.random() - 0.5) * 6,
          y: roofY - 56,
          vx: 24 + Math.random() * 14,
          vy: -18 - Math.random() * 9,
          life: 0,
          maxLife: 2.3 + Math.random() * 0.45,
          img,
        });
      }
    }

    for (let i = this.funnelPuffs.length - 1; i >= 0; i--) {
      const pf = this.funnelPuffs[i];
      pf.life += dt;
      if (pf.life >= pf.maxLife) {
        pf.img.destroy();
        this.funnelPuffs.splice(i, 1);
        continue;
      }
      const prog = pf.life / pf.maxLife;
      pf.x += (pf.vx + prog * 14) * dt;
      pf.y += pf.vy * (1 - prog * 0.48) * dt;
      const stageIdx = Math.min(3, Math.floor(prog * 4));
      const texKey = `tex_funnel_puff_${stageIdx}`;
      if (pf.img.texture.key !== texKey && this.textures.exists(texKey)) {
        pf.img.setTexture(texKey);
      }
      const scale = 0.72 + prog * 0.62;
      const alpha =
        prog < 0.14 ? (prog / 0.14) * 0.86 : Math.max(0, (1 - (prog - 0.14) / 0.86) * 0.86);
      pf.img.setPosition(Math.round(pf.x), Math.round(pf.y)).setScale(scale).setAlpha(alpha);
    }

    this.ambientEmitterAccum += dt;
    if (this.ambientEmitterAccum < 0.085) return;
    this.ambientEmitterAccum = 0;

    const roofY = this.getFunnelRoofLocalY();
    for (const fx of this.getFunnelLocalXs()) {
      if (Math.random() < 0.18) {
        this.particles.push({
          x: fx + (Math.random() - 0.5) * 6,
          y: roofY - 56,
          vx: 14 + Math.random() * 18,
          vy: -28 - Math.random() * 14,
          gravity: 14,
          size: 2,
          color: 0xfbbf24,
          coreColor: 0xfef9c3,
          alpha: 0.88,
          life: 0,
          maxLife: 0.58,
        });
      }
    }

    // Helicopter rotor downwash spray across the Helipad when hovering!
    if (this.sim.helicopter.phase === 'hovering') {
      const helipad = this.sim.rooms.find((r) => r.id === 'helipad');
      if (helipad) {
        const px = helipad.x + helipad.width * 0.5 - SHIP_ORIGIN_X;
        const py = helipad.y + helipad.height - 15 - SHIP_ORIGIN_Y;
        for (const dir of [-1, 1]) {
          this.particles.push({
            x: px + dir * (12 + Math.random() * 24),
            y: py - 2,
            vx: dir * (58 + Math.random() * 42),
            vy: -6 - Math.random() * 10,
            gravity: -4,
            size: 2.5,
            color: 0xbae6fd,
            alpha: 0.52,
            life: 0,
            maxLife: 0.42,
          });
        }
      }
    }

    for (const rm of this.sim.getWorkingRooms()) {
      // Rising natural ocean air bubbles inside flooded rooms
      const shown = this.shownWater(rm);
      if (shown >= 1 && Math.random() < 0.3 * shown) {
        const fillH = Math.min(rm.height - 10, (shown / MAX_ROOM_WATER) * (rm.height - 14));
        this.particles.push({
          x: rm.x + 18 + Math.random() * (rm.width - 36) - SHIP_ORIGIN_X,
          y: rm.y + rm.height - 8 - SHIP_ORIGIN_Y,
          vx: (Math.random() - 0.5) * 9,
          vy: -19 - Math.random() * 14,
          gravity: -9,
          size: 2.5,
          color: 0xbae6fd,
          coreColor: 0xffffff,
          alpha: 0.74,
          life: 0,
          maxLife: Math.max(0.25, Math.min(0.75, fillH / 28)),
        });
      }

      if (rm.crisis?.kind !== 'sev1_leak') continue;
      const bx = rm.x + getRoomBays(rm).crisis - SHIP_ORIGIN_X + 8;
      const by = rm.y + rm.height - 34 - SHIP_ORIGIN_Y;
      this.particles.push({
        x: bx + (Math.random() - 0.5) * 4,
        y: by,
        vx: 18 + Math.random() * 28,
        vy: -26 - Math.random() * 22,
        gravity: 185,
        size: 3,
        color: Math.random() < 0.55 ? 0x38bdf8 : 0xbae6fd,
        coreColor: 0xf0f9ff,
        alpha: 0.94,
        life: 0,
        maxLife: 0.46,
      });
    }
  }

  private spawnActionBurst(x: number, y: number, kind: string): void {
    const palette =
      kind === 'fix'
        ? [0x34d399, 0xfbbf24, 0x38bdf8]
        : kind === 'vest'
          ? [0xfde047, 0x4ade80, 0xfbbf24]
          : kind === 'grift'
            ? [0xfde047, 0x38bdf8, 0xfef08a]
            : kind === 'whistleblow'
              ? [0x38bdf8, 0x67e8f9, 0xfde047]
              : kind === 'splash'
                ? [0x0ea5e9, 0x38bdf8, 0xf0f9ff]
                : [0xf43f5e, 0xfbbf24, 0xc084fc];

    this.shockwaves.push({
      x,
      y,
      startR: 6,
      endR: kind === 'vest' ? 58 : kind === 'whistleblow' ? 52 : 42,
      color: palette[0],
      life: 0,
      maxLife: 0.44,
    });

    if (kind === 'fix' || kind === 'whistleblow') {
      // Secondary crisp inner pulse ring for weld strike / Git Blame radar ping!
      this.shockwaves.push({
        x,
        y,
        startR: 4,
        endR: 28,
        color: palette[1],
        life: -0.1,
        maxLife: 0.42,
      });
    }

    const count = kind === 'fix' ? 26 : 22;
    for (let i = 0; i < count; i++) {
      const ang =
        kind === 'fix'
          ? -Math.PI * 0.85 + Math.random() * Math.PI * 0.85
          : (i / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.35;
      const spd = (kind === 'fix' ? 65 : 44) + Math.random() * 98;
      this.particles.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - (kind === 'grift' ? 46 : 30),
        gravity: kind === 'grift' || kind === 'whistleblow' ? 45 : 210,
        size: 3 + (i % 2),
        color: palette[i % palette.length],
        coreColor: 0xffffff,
        alpha: 1,
        life: 0,
        maxLife: 0.48 + Math.random() * 0.28,
      });
    }
  }

  private spawnPopText(x: number, y: number, text: string, color: string): void {
    const obj = this.add
      .text(x, y, text, {
        fontFamily: 'JetBrains Mono, monospace',
        fontSize: '10px',
        fontStyle: 'bold',
        color,
        stroke: '#050811',
        strokeThickness: 3.5,
      })
      .setOrigin(0.5);
    this.labelLayer.add(obj);
    this.popTexts.push({ x, y, life: 0, maxLife: 1.05, obj });
  }

  private stepParticlesPopTextsAndTokens(dt: number): void {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life += dt;
      if (p.life >= p.maxLife) {
        this.particles.splice(i, 1);
        continue;
      }
      p.vy += p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }

    for (let i = this.shockwaves.length - 1; i >= 0; i--) {
      this.shockwaves[i].life += dt;
      if (this.shockwaves[i].life >= this.shockwaves[i].maxLife) {
        this.shockwaves.splice(i, 1);
      }
    }

    for (let i = this.popTexts.length - 1; i >= 0; i--) {
      const pt = this.popTexts[i];
      pt.life += dt;
      if (pt.life >= pt.maxLife) {
        pt.obj.destroy();
        this.popTexts.splice(i, 1);
        continue;
      }
      pt.y -= 20 * dt;
      pt.obj.setPosition(pt.x, pt.y);
      pt.obj.setAlpha(1 - Math.pow(pt.life / pt.maxLife, 1.6));
    }

    for (let i = this.arcTokens.length - 1; i >= 0; i--) {
      const ch = this.arcTokens[i];
      ch.progress += dt / ch.duration;
      if (ch.progress >= 1) {
        const kind = ch.kind;
        const relic = ch.relicPing;
        ch.container.destroy();
        this.arcTokens.splice(i, 1);
        if (kind !== 'water_drop') {
          this.onOfferPulse?.(kind, relic);
        }
        continue;
      }
      const u = 1 - ch.progress;
      const t = ch.progress;
      const bx = u * u * ch.startX + 2 * u * t * ch.ctrlX + t * t * ch.endX;
      const by = u * u * ch.startY + 2 * u * t * ch.ctrlY + t * t * ch.endY;
      const scale = 1 + Math.sin(t * Math.PI) * 0.2;
      ch.container.setPosition(bx, by).setScale(scale).setAlpha(t > 0.85 ? (1 - t) / 0.15 : 1);
    }
  }

  private getDeckFloorLocalY(deckFloat: number, x: number): number {
    const loDeck = Math.max(1, Math.min(this.sim.maxDeck, Math.floor(deckFloat)));
    const hiDeck = Math.max(1, Math.min(this.sim.maxDeck, Math.ceil(deckFloat)));
    const frac = deckFloat - loDeck;

    const getFloorForIntDeck = (d: number): number => {
      const room = this.sim.getRoomAt(d, x) ?? this.sim.rooms.find((r) => r.deck === d)!;
      // The open-air helipad stands on a raised pad; every cabin shares the same floor inset.
      return room.id === 'helipad'
        ? room.y + room.height - 14 - SHIP_ORIGIN_Y
        : room.y + room.height - 5 - SHIP_ORIGIN_Y;
    };

    const yLo = getFloorForIntDeck(loDeck);
    const yHi = getFloorForIntDeck(hiDeck);
    return yLo + (yHi - yLo) * frac;
  }

  private getHelipadCenterX(): number {
    const pad = this.sim.rooms.find((r) => r.id === 'helipad');
    return pad ? pad.x + pad.width * 0.5 : SHIP_RIGHT_X - 124;
  }

  /** Enclosed top-deck cabins (everything on the top deck except the open-air helipad). */
  private getTopDeckCabins(): RoomState[] {
    return this.sim.rooms
      .filter((r) => r.deck === this.sim.maxDeck && r.id !== 'helipad')
      .sort((a, b) => a.x - b.x);
  }

  /** The two funnels sit on the roof of the west-most top-deck cabin. */
  private getFunnelLocalXs(): number[] {
    const cabin = this.getTopDeckCabins()[0] ?? this.sim.rooms[0];
    return [cabin.x + cabin.width * 0.3 - SHIP_ORIGIN_X, cabin.x + cabin.width * 0.58 - SHIP_ORIGIN_X];
  }

  private getFunnelRoofLocalY(): number {
    const cabin = this.getTopDeckCabins()[0] ?? this.sim.rooms[0];
    return cabin.y + 8 - SHIP_ORIGIN_Y;
  }

  // ==================== DECLUTTERED SHIP DIORAMA RENDERER ====================

  private getRoomTextureKey(room: RoomState): string {
    const key = `tex_plain_${room.id}`;
    if (this.textures.exists(key)) return key;
    // Rooms without a bespoke shell fall back by deck so unknown ids still render.
    if (room.deck >= this.sim.maxDeck) return 'tex_plain_recruiter_lounge';
    return room.deck <= 1 ? 'tex_plain_infra' : 'tex_plain_platform';
  }

  private renderCutawayShip(t: number): void {
    const sinkOffset = Math.max(0, (this.sim.globalFlood - 10) * 0.45);
    const bob = Math.sin(t * 1.4) * 1.6;
    // The pivot sits at the hull's centre so the list tilts the whole 3x4 grid evenly.
    this.shipContainer.setPosition(SHIP_ORIGIN_X, SHIP_ORIGIN_Y - 4 + sinkOffset + bob);
    this.shipContainer.setRotation(Phaser.Math.DegToRad(this.visualTiltDeg * 0.38));

    const ug = this.hullUnderGraphics;
    const rag = this.roomAnimGraphics;
    const fg = this.fxGraphics;
    ug.clear();
    rag.clear();
    this.waterRenderer.beginFrame();
    fg.clear();

    const usedGirders = new Set<string>();
    const usedPillars = new Set<string>();
    const usedRoomBgs = new Set<string>();
    const usedCompSprites = new Set<string>();
    const usedProps = new Set<string>();
    const usedSprites = new Set<string>();
    const usedLights = new Set<string>();
    const usedLabels = new Set<string>();

    const projectedWater = this.sim.calculateProjectedEndOfSprintWater();
    const deepForecastIds = new Set(
      this.sim
        .getVisibleForecasts()
        .filter((f) => f.roundsAway === 2)
        .map((f) => f.roomId),
    );
    const bottomRoomY = Math.max(...this.sim.rooms.map((r) => r.y + r.height));
    const topCabins = this.getTopDeckCabins();
    const topDeckRef = this.sim.rooms.find((r) => r.deck === this.sim.maxDeck)!;
    const helipadRoom = this.sim.rooms.find((r) => r.id === 'helipad') ?? topDeckRef;

    const hullLeft = SHIP_LEFT_X - 2 - SHIP_ORIGIN_X;
    const hullRight = SHIP_RIGHT_X + 2 - SHIP_ORIGIN_X;
    // The navy hull spans the floodable decks; the top deck is superstructure + open helipad.
    const hullTop = topDeckRef.y + topDeckRef.height - SHIP_ORIGIN_Y;
    const hullBot = bottomRoomY + 26 - SHIP_ORIGIN_Y;
    const navySpan = hullBot - hullTop;

    // Bow / stern art scales with the hull height but is width-capped so the taller
    // 4-deck hull does not push the ship wider than the camera framing expects.
    const sternH = navySpan / 0.72;
    const sternW = sternH * (536 / 525) * 0.34;
    this.exteriorImgs.stern
      .setPosition(hullLeft + 3, hullBot)
      .setDisplaySize(Math.max(110, Math.min(170, sternW)), sternH)
      .setVisible(true);

    const bowH = navySpan / 0.68;
    const bowW = bowH * (527 / 562) * 0.36;
    this.exteriorImgs.bow
      .setPosition(hullRight - 3, hullBot)
      .setDisplaySize(Math.max(118, Math.min(170, bowW)), bowH)
      .setVisible(true);

    const loungeRoofY = this.getFunnelRoofLocalY();
    const funnelXs = this.getFunnelLocalXs();
    this.exteriorImgs.funnel1
      .setPosition(funnelXs[0], loungeRoofY + 6)
      .setDisplaySize(46, 54)
      .setVisible(true);
    this.exteriorImgs.funnel2
      .setPosition(funnelXs[1], loungeRoofY + 6)
      .setDisplaySize(46, 54)
      .setVisible(true);

    const helipadFloorY = helipadRoom.y + helipadRoom.height - SHIP_ORIGIN_Y;
    this.exteriorImgs.helipad
      .setPosition(helipadRoom.x - SHIP_ORIGIN_X - 4, helipadFloorY + 6)
      .setDisplaySize(helipadRoom.width + 10, 44)
      .setVisible(true);

    ug.fillStyle(0x212c48, 1);
    ug.fillRect(hullLeft, hullTop - 10, hullRight - hullLeft, navySpan + 10);
    ug.fillStyle(0xebeef2, 1);
    ug.fillRect(hullLeft, hullTop - 12, hullRight - hullLeft, 8);
    ug.fillStyle(0xc59f54, 1);
    ug.fillRect(hullLeft, hullTop - 4, hullRight - hullLeft, 4);

    this.keelTile
      .setPosition(hullLeft, hullBot)
      .setSize(hullRight - hullLeft, 32)
      .setVisible(true);

    // Riveted bronze-steel cross-section framing: outer hull posts + one bulkhead per room boundary.
    // Bulkheads between two cabins run the full height; where the top deck is open air
    // (the helipad) they stop at the weather deck.
    const keelLocalY = bottomRoomY - SHIP_ORIGIN_Y;
    const cabinTopY = topDeckRef.y + 6 - SHIP_ORIGIN_Y;
    const cabinLeftX = (topCabins[0]?.x ?? SHIP_LEFT_X) - SHIP_ORIGIN_X;
    const lastCabin = topCabins[topCabins.length - 1];
    const cabinRightX = (lastCabin ? lastCabin.x + lastCabin.width : SHIP_LEFT_X) - SHIP_ORIGIN_X;
    const isCabinEdgeX = (localX: number): boolean =>
      topCabins.length > 0 && localX >= cabinLeftX - 6 && localX <= cabinRightX + 6;

    const postXs = [SHIP_LEFT_X - 2, ...DOOR_X, SHIP_RIGHT_X + 2].map((x) => x - SHIP_ORIGIN_X);
    postXs.forEach((px, idx) => {
      const outer = idx === 0 || idx === postXs.length - 1;
      const startY = isCabinEdgeX(px) ? cabinTopY : hullTop;
      this.drawPillar(`post_${idx}`, px, startY, outer ? 12 : 10, Math.max(40, keelLocalY - startY), usedPillars);
    });
    if (topCabins.length > 0) {
      this.drawGirder('girder_cabin_roof', cabinLeftX - 6, cabinTopY - 6, cabinRightX - cabinLeftX + 12, usedGirders);
      this.drawGirder('girder_cabin_floor', cabinLeftX - 6, hullTop - 6, cabinRightX - cabinLeftX + 12, usedGirders);
    }

    // 2. Render Plain Compartment Shells + Layered High-Resolution Pixel-Art Components!
    const interiorCb = {
      drawCompSprite: (spec: CompSpriteSpec, used: Set<string>) => this.drawCompSprite(spec, used),
      drawSoftLight: (
        id: string,
        x: number,
        y: number,
        dia: number,
        tint: number,
        alpha: number,
        used: Set<string>,
      ) => this.drawSoftLight(id, x, y, dia, tint, alpha, used),
      drawLightSprite: (
        id: string,
        key: string,
        x: number,
        y: number,
        w: number,
        h: number,
        tint: number,
        alpha: number,
        used: Set<string>,
      ) => this.drawLightSprite(id, key, x, y, w, h, tint, alpha, used),
    };

    for (const room of this.sim.rooms) {
      const rx = room.x - SHIP_ORIGIN_X;
      const ry = room.y - SHIP_ORIGIN_Y;
      const floods = room.deck < this.sim.maxDeck;

      if (room.id === 'helipad') {
        const h = this.sim.helicopter;
        const badgeCount = this.sim.getBadgeCount(this.sim.playerId);
        const qualified = this.sim.canManagerBoardChopper(this.sim.player);
        const padX = rx + room.width * 0.5;
        const padY = ry + room.height - 42;

        // Animated pixel helipad perimeter landing beacons
        const beaconCol =
          h.phase === 'hovering' ? (qualified ? 0x4ade80 : 0xfacc15) : qualified ? 0x34d399 : 0x38bdf8;
        const beaconBlink = 0.45 + 0.55 * Math.abs(Math.sin(t * (h.phase === 'hovering' ? 8 : 3.2)));
        for (let bi = 0; bi < 4; bi++) {
          const bx = rx + 26 + bi * ((room.width - 52) / 3);
          const by = ry + room.height - 13;
          rag.fillStyle(beaconCol, beaconBlink * 0.9);
          rag.fillRect(Math.round(bx - 2), by, 4, 2);
        }
        if (h.phase === 'hovering' || qualified) {
          this.drawSoftLight(
            'helipad_deck_glow',
            padX,
            ry + room.height - 14,
            120,
            beaconCol,
            0.18 * beaconBlink,
            usedLights,
          );
        }
        // Painted "H" touchdown marker so the pad reads at a glance even with no chopper around.
        rag.fillStyle(0xfef08a, 0.5);
        rag.fillRect(Math.round(padX - 9), ry + room.height - 12, 3, 5);
        rag.fillRect(Math.round(padX + 6), ry + room.height - 12, 3, 5);
        rag.fillRect(Math.round(padX - 9), ry + room.height - 10, 18, 1);
        this.drawLabel(`lbl_${room.id}`, rx + room.width - 8, ry + 14, '◆ HELIPAD', '#7dd3fc', '8px', usedLabels, 1);
        continue;
      }

      if (!floods) {
        // Top-deck cabins (Recruiter Lounge, Bridge): dry superstructure with a trimmed roof line.
        const cabinH = room.height - 8;
        const cabinY = ry + 8;

        ug.fillStyle(0x0b0f19, 1);
        ug.fillRect(rx - 4, cabinY - 4, room.width + 8, cabinH + 6);
        ug.fillStyle(0x38bdf8, 1);
        ug.fillRect(rx - 6, cabinY - 7, room.width + 12, 5);
        ug.fillStyle(0xfef08a, 0.85);
        ug.fillRect(rx - 6, cabinY - 6, room.width + 12, 1.5);

        this.drawRoomBackdrop(
          room.id,
          this.getRoomTextureKey(room),
          rx,
          cabinY,
          room.width,
          cabinH,
          false,
          0xffffff,
          usedRoomBgs,
        );

        this.roomInteriorAnimator.renderRoomDetails({
          scene: this,
          rag,
          room,
          rx,
          ry: cabinY,
          floorY: ry + room.height - 5,
          t,
          drainTimer: 0,
          floods: false,
          usedCompSprites,
          usedLights,
          cb: interiorCb,
        });

        this.drawLabel(
          `lbl_${room.id}`,
          rx + 10,
          cabinY + 11,
          `◆ ${room.shortName.toUpperCase()}`,
          '#7dd3fc',
          '8px',
          usedLabels,
          0,
        );
        continue;
      }

      const texKey = this.getRoomTextureKey(room);
      const shownWater = this.shownWater(room);
      const visWater = this.visualWater.get(room.id) ?? shownWater;
      // While rival turns play back, the forecast flood is not shown early.
      const projWater = this.heldWater ? shownWater : (projectedWater[room.id] ?? room.water);

      const dangerRed = shownWater >= 3 || projWater >= MAX_ROOM_WATER;
      const alarmPulse = dangerRed ? 0.5 + 0.5 * Math.sin(t * 8.5) : 0;
      // Full-brightness untinted 0xffffff room interiors (crimson tint only on critical/submerged flood!)
      const roomTint =
        shownWater >= MAX_ROOM_WATER
          ? 0xe88ba0
          : dangerRed && alarmPulse > 0.62
            ? 0xffccd8
            : 0xffffff;

      this.drawRoomBackdrop(
        room.id,
        texKey,
        rx + 2,
        ry + 2,
        room.width - 4,
        room.height - 4,
        false,
        roomTint,
        usedRoomBgs,
      );

      // Layered High-Resolution Pixel-Art Components (monitors, consoles, boilers, racks, portholes)
      const roomDrainTimer = this.roomDrainTimers.get(room.id) ?? 0;
      this.roomInteriorAnimator.renderRoomDetails({
        scene: this,
        rag,
        room,
        rx,
        ry,
        floorY: ry + room.height - 5,
        t,
        drainTimer: roomDrainTimer,
        floods: true,
        usedCompSprites,
        usedLights,
        cb: interiorCb,
      });

      this.drawGirder(`girder_${room.id}`, rx - 2, ry + room.height - 6, room.width + 4, usedGirders);

      const ownerColor = room.ownerId ? RIVAL_PROFILES[room.ownerId].color : 0x94a3b8;
      const isPlayerHome = room.ownerId === this.sim.playerId;
      // Warm architectural brass-steel inner shadow rim + crisp owner pennant stripe (zero 1px neon boxes!)
      fg.lineStyle(1.5, 0x0b0f19, 0.92);
      fg.strokeRect(rx + 2, ry + 2, room.width - 4, room.height - 6);
      if (isPlayerHome) {
        fg.lineStyle(1.4, ownerColor, 0.36);
        fg.strokeRect(rx + 3, ry + 3, room.width - 6, room.height - 8);
      }
      fg.fillStyle(ownerColor, 1);
      fg.fillRect(rx + 4, ry + 5, 4, 15);

      // Modular HD Pixel-Art Compartment Floodwater, Caustics, Seafoam Crest & Waterfall Cascade!
      const { waterTop, waterBot } = this.waterRenderer.renderRoomWater({
        room,
        rx,
        ry,
        visWater,
        shipTiltDeg: this.visualTiltDeg,
        drainTimer: roomDrainTimer,
        t,
        drawLightSprite: (id, key, x, y, w, h, tint, alpha, used) =>
          this.drawLightSprite(id, key, x, y, w, h, tint, alpha, used),
        usedLights,
      });

      // Sweeping Cyan Git Blame Laser-Scan Bar when room is audited!
      const scanLeft = this.roomScanTimers.get(room.id) ?? 0;
      if (scanLeft > 0) {
        const scanProg = 1 - Math.min(1, scanLeft / 0.78);
        const scanX = rx + 8 + scanProg * (room.width - 16);
        fg.fillStyle(0x38bdf8, 0.24 * (1 - scanProg * 0.5));
        fg.fillRect(Math.max(rx + 4, scanX - 26), ry + 4, 26, room.height - 8);
        fg.lineStyle(2.5, 0xe0f2fe, 0.95);
        fg.lineBetween(scanX, ry + 4, scanX, ry + room.height - 4);
      }

      // Single Dedicated Hazard Slot (Bolted High-Res Pixel-Art Breach Flange or AI Demo Bomb!)
      const bays = getRoomBays(room);
      const cx = Math.round(rx + bays.crisis);
      const cy = Math.round(ry + room.height - 30);
      const isRoomHovered = this.hoveredShipPoint?.room?.id === room.id;
      const hoverBoost = isRoomHovered ? 1.06 : 1.0;

      if (room.crisis) {
        if (room.crisis.kind === 'ai_demo_bomb') {
          const urgent = room.crisis.turnsLeft <= 1;
          const jx = urgent ? Math.round(Math.sin(Math.floor(t * 14)) * 1.5) : 0;
          const bombTex = room.col === 1 ? 'prop_kiosk' : 'prop_ai_banner';
          const bombSize = bombTex === 'prop_kiosk' ? 42 : 38;
          this.drawProp(`cr_${room.id}`, bombTex, cx + jx, cy - 3, Math.round(bombSize * hoverBoost), usedProps);
          this.drawSoftLight(`lg_cr_${room.id}`, cx, cy, 60, urgent ? 0xf43f5e : 0x38bdf8, 0.22, usedLights);
          fg.fillStyle(urgent ? 0x4c0519 : 0x0c4a6e, 0.94);
          fg.fillRoundedRect(cx + jx - 40, cy + 9, 80, 15, 4);
          fg.lineStyle(1.5, urgent ? 0xfda4af : 0x7dd3fc, 0.98);
          fg.strokeRoundedRect(cx + jx - 40, cy + 9, 80, 15, 4);
          this.drawLabel(
            `cr_lbl_${room.id}`,
            cx + jx,
            cy + 16.5,
            `▲ AI BOMB (${room.crisis.turnsLeft}T)`,
            urgent ? '#ffe4e6' : '#e0f2fe',
            '7.5px',
            usedLabels,
          );
        } else {
          const breachTex = this.textures.exists('comp_hull_breach')
            ? 'comp_hull_breach'
            : 'prop_breach';
          this.drawProp(
            `cr_${room.id}`,
            breachTex,
            cx,
            cy - 2,
            Math.round(44 * hoverBoost),
            usedProps,
          );
          this.drawSoftLight(`lg_cr_${room.id}`, cx + 4, cy, 58, 0x38bdf8, 0.2, usedLights);

          this.waterRenderer.renderBreachWaterJet({
            cx,
            cy,
            visWater,
            waterTop,
            waterBot,
            t,
          });

          fg.fillStyle(0x0c4a6e, 0.95);
          fg.fillRoundedRect(cx - 34, cy + 9, 68, 15, 4);
          fg.lineStyle(1.5, 0x7dd3fc, 0.98);
          fg.strokeRoundedRect(cx - 34, cy + 9, 68, 15, 4);
          this.drawLabel(`cr_lbl_${room.id}`, cx, cy + 16.5, `▼ LEAK +1`, '#e0f2fe', '7.5px', usedLabels);
        }
      } else if (room.forecastCrisis && !this.heldWater) {
        fg.fillStyle(0x451a03, 0.9);
        fg.fillRoundedRect(cx - 40, cy + 9, 80, 15, 4);
        fg.lineStyle(1.4, 0xfbbf24, 0.92);
        fg.strokeRoundedRect(cx - 40, cy + 9, 80, 15, 4);
        this.drawLabel(
          `cr_lbl_${room.id}`,
          cx,
          cy + 16.5,
          `▲ NEXT: LEAK`,
          '#fde68a',
          '7.5px',
          usedLabels,
        );
      } else if (deepForecastIds.has(room.id) && !this.heldWater) {
        // Two rounds out: only visible to a player who read the Captain's Log.
        fg.fillStyle(0x1e1b4b, 0.88);
        fg.fillRoundedRect(cx - 40, cy + 9, 80, 15, 4);
        fg.lineStyle(1.2, 0xa5b4fc, 0.85);
        fg.strokeRoundedRect(cx - 40, cy + 9, 80, 15, 4);
        this.drawLabel(
          `cr_lbl_${room.id}`,
          cx,
          cy + 16.5,
          `◇ IN 2: LEAK`,
          '#c7d2fe',
          '7.5px',
          usedLabels,
        );
      }

      // Sprint Goal marker: a pulsing gold tag on the room that holds this round's bonus.
      const goal = this.sim.roundBounty;
      if (goal && !goal.claimedBy && goal.roomId === room.id && !this.heldWater) {
        const gx = Math.round(rx + room.width / 2);
        const gy = Math.round(ry + 24);
        const pulse = 0.72 + 0.28 * Math.sin(t * 5);
        fg.fillStyle(0x422006, 0.92);
        fg.fillRoundedRect(gx - 46, gy - 8, 92, 16, 4);
        fg.lineStyle(1.6, 0xfde047, pulse);
        fg.strokeRoundedRect(gx - 46, gy - 8, 92, 16, 4);
        this.drawLabel(
          `goal_lbl_${room.id}`,
          gx,
          gy,
          `◎ GOAL +$${Math.round(goal.rewardK * this.sim.hazardPayMult)}K`,
          '#fef08a',
          '7.5px',
          usedLabels,
        );
      }

      if (room.lootCrate) {
        const lootDef = LOOT_ITEM_CATALOG[room.lootCrate];
        // The crate takes the hazard slot when it is free, otherwise the spot just west of it.
        const crateX = Math.round(room.crisis ? cx - 46 : cx);
        const crateBob = visWater >= 0.4 ? Math.round(Math.sin(Math.floor(t * 6) * 0.6) * 2) : 0;
        const crateBaseY =
          visWater >= 0.65
            ? Math.round(waterTop + 8 + crateBob)
            : Math.round(ry + room.height - 6);
        if (this.textures.exists('comp_loot_crate')) {
          this.drawProp(`loot_spr_${room.id}`, 'comp_loot_crate', crateX, crateBaseY - 16, 32, usedProps);
        }
        // In the Cargo Hold the loot is the whole point: a brighter, pulsing glow with rising motes.
        const inCargo = room.stationKind === 'cargo_crates';
        const lootPulse = 0.5 + 0.5 * Math.sin(t * 4.2);
        this.drawSoftLight(
          `lg_loot_${room.id}`,
          crateX,
          crateBaseY - 16,
          inCargo ? 78 + lootPulse * 14 : 50,
          0xfde047,
          inCargo ? 0.3 + 0.16 * lootPulse : 0.24,
          usedLights,
        );
        if (inCargo) {
          for (let sIdx = 0; sIdx < 4; sIdx++) {
            const rise = (t * 0.7 + sIdx * 0.25) % 1;
            fg.fillStyle(sIdx % 2 === 0 ? 0xfef9c3 : 0xfde047, (1 - rise) * 0.95);
            fg.fillRect(
              Math.round(crateX - 14 + sIdx * 9 + Math.sin(t * 3 + sIdx) * 2),
              Math.round(crateBaseY - 30 - rise * 26),
              2,
              2,
            );
          }
        }
        this.drawLabel(
          `loot_lbl_${room.id}`,
          crateX,
          crateBaseY - 38,
          `${lootDef.icon} CRATE`,
          '#fef08a',
          '7.5px',
          usedLabels,
        );
      }

      // Single-Line Slim Bulkhead Nameplate + Inline Patch Seal + 4 Glowing Ocean-Blue Water LEDs!
      const ownerCss = room.ownerId ? RIVAL_PROFILES[room.ownerId].cssColor : '#e2e8f0';
      const sysDef = ROOM_SYSTEM_CATALOG[room.id];
      const sysOffline = Boolean(sysDef && shownWater >= 3);
      const drainBit = room.hasDrainValve ? ' +$50K' : '';
      const roomTitle = room.shortName.toUpperCase();
      const bulkheadLabel = sysOffline
        ? `! ${roomTitle} OFF`
        : room.ownerId === this.sim.playerId
          ? `★ ${roomTitle}${drainBit}`
          : `${roomTitle}${drainBit}`;

      this.drawLabel(
        `lbl_${room.id}`,
        rx + 11,
        ry + 12,
        bulkheadLabel,
        shownWater >= MAX_ROOM_WATER || sysOffline ? '#fda4af' : ownerCss,
        '8px',
        usedLabels,
        0,
      );

      // 4 glowing ocean-blue bulkhead water LEDs in the top-right corner of the nameplate strip.
      const gaugeRightX = rx + room.width - 8;
      const gaugeY = ry + 11.5;
      const gaugeW = 52;
      fg.fillStyle(0x060b18, 0.92);
      fg.fillRoundedRect(gaugeRightX - gaugeW, gaugeY - 7, gaugeW, 14, 7);
      fg.lineStyle(1.2, 0x334155, 0.9);
      fg.strokeRoundedRect(gaugeRightX - gaugeW, gaugeY - 7, gaugeW, 14, 7);
      for (let b = 0; b < MAX_ROOM_WATER; b++) {
        const cxLed = gaugeRightX - gaugeW + 8 + b * 12;
        const isFilled = b < shownWater;
        const isIncoming = !isFilled && b < projWater;
        if (isFilled) {
          const fillCol =
            shownWater >= 4 ? 0xef4444 : shownWater === 3 ? 0xf59e0b : 0x38bdf8;
          const coreCol =
            shownWater >= 4 ? 0xfecaca : shownWater === 3 ? 0xfef08a : 0xe0f2fe;
          fg.fillStyle(fillCol, 0.34);
          fg.fillCircle(cxLed, gaugeY, 5.4);
          fg.fillStyle(fillCol, 1);
          fg.fillCircle(cxLed, gaugeY, 3.8);
          fg.fillStyle(coreCol, 0.95);
          fg.fillCircle(cxLed - 1, gaugeY - 1, 1.4);
        } else if (isIncoming) {
          const blink = 0.45 + 0.55 * Math.abs(Math.sin(t * 7));
          fg.fillStyle(0x38bdf8, 0.32 * blink);
          fg.fillCircle(cxLed, gaugeY, 4.6);
          fg.lineStyle(1.5, 0x7dd3fc, blink);
          fg.strokeCircle(cxLed, gaugeY, 3.7);
        } else {
          fg.fillStyle(0x0f172a, 0.98);
          fg.fillCircle(cxLed, gaugeY, 3.7);
          fg.lineStyle(1, 0x475569, 0.85);
          fg.strokeCircle(cxLed, gaugeY, 3.7);
        }
      }

      // Compact patch / reinforcement seal tucked just left of the water LEDs.
      const sealW = 58;
      const sealX = gaugeRightX - gaugeW - 4 - sealW * 0.5;
      const sealY = ry + 11.5;
      if (room.patchState === 'reinforced') {
        fg.fillStyle(0x064e3b, 0.94);
        fg.fillRoundedRect(sealX - sealW * 0.5, sealY - 7, sealW, 14, 4);
        fg.lineStyle(1.3, 0x34d399, 0.96);
        fg.strokeRoundedRect(sealX - sealW * 0.5, sealY - 7, sealW, 14, 4);
        this.drawLabel(
          `patch_${room.id}`,
          sealX,
          sealY,
          room.shieldReady ? '◆ REINF+' : '◆ REINF',
          '#a7f3d0',
          '7px',
          usedLabels,
        );
      } else if (room.patchState === 'patched') {
        const isOwnSlop = room.latentDefect?.authorId === this.sim.playerId;
        if (isOwnSlop && room.latentDefect) {
          fg.fillStyle(0x451a03, 0.94);
          fg.fillRoundedRect(sealX - sealW * 0.5, sealY - 7, sealW, 14, 4);
          fg.lineStyle(1.4, 0xfde047, 0.98);
          fg.strokeRoundedRect(sealX - sealW * 0.5, sealY - 7, sealW, 14, 4);
          this.drawLabel(
            `patch_${room.id}`,
            sealX,
            sealY,
            `▲ SLOP ${room.latentDefect.turnsLeft}T`,
            '#fef08a',
            '7px',
            usedLabels,
          );
        } else {
          const showTell = Boolean(
            room.latentDefect &&
              (room.latentDefect.turnsLeft <= 1 || this.sim.playerPerks.has('strict_linter_ci')),
          );
          const jitter = showTell ? Math.round(Math.sin(t * 26) * 1.5) : 0;
          fg.fillStyle(showTell ? 0x1e1b4b : 0x0f2937, 0.94);
          fg.fillRoundedRect(sealX - sealW * 0.5 + jitter, sealY - 7, sealW, 14, 4);
          fg.lineStyle(1.3, showTell ? 0x38bdf8 : 0x6ee7b7, 0.95);
          fg.strokeRoundedRect(sealX - sealW * 0.5 + jitter, sealY - 7, sealW, 14, 4);
          this.drawLabel(
            `patch_${room.id}`,
            sealX + jitter,
            sealY,
            `✓ PATCH${showTell ? '*' : ''}`,
            showTell ? '#bae6fd' : '#d1fae5',
            '7px',
            usedLabels,
          );
        }
      }
    }

    // 3. Doorways, companionway ladders, brass hatch collars & pulled shutters: all from ShipLayout.
    const roomById = new Map(this.sim.rooms.map((r) => [r.id, r] as const));
    const roomAt = (deck: number, col: number): RoomState | undefined =>
      this.sim.rooms.find((r) => r.deck === deck && r.col === col);
    const floorLocalY = (r: RoomState): number => r.y + r.height - 5 - SHIP_ORIGIN_Y;

    // Doorways: a watertight door frame cut through the bulkhead between side-by-side rooms.
    for (const edge of ROOM_EDGES) {
      if (edge.kind !== 'door') continue;
      const a = roomById.get(edge.fromRoom);
      const b = roomById.get(edge.toRoom);
      if (!a || !b) continue;
      const dx = Math.round(edge.x - SHIP_ORIGIN_X);
      const fy = floorLocalY(a);
      const doorH = 52;
      const sealed = a.bulkheadClosed || b.bulkheadClosed;
      // Brass coaming
      rag.fillStyle(0x070b16, 1);
      rag.fillRect(dx - 9, fy - doorH - 3, 18, doorH + 3);
      rag.fillStyle(0xc59f54, 1);
      rag.fillRect(dx - 8, fy - doorH - 2, 16, doorH + 2);
      rag.fillStyle(0x8a6a34, 1);
      rag.fillRect(dx - 8, fy - doorH - 2, 16, 2);
      if (sealed) {
        // Closed bulkhead door: riveted red plate with a locking wheel
        rag.fillStyle(0x7f1d1d, 1);
        rag.fillRect(dx - 6, fy - doorH, 12, doorH);
        rag.fillStyle(0xb91c1c, 1);
        rag.fillRect(dx - 6, fy - doorH, 4, doorH);
        rag.fillStyle(0xfef08a, 1);
        rag.fillRect(dx - 3, fy - doorH * 0.5 - 3, 6, 6);
        rag.fillStyle(0x7f1d1d, 1);
        rag.fillRect(dx - 1, fy - doorH * 0.5 - 1, 2, 2);
      } else {
        // Open passage: dark opening, lit threshold, hinged door leaf swung flat against the wall
        rag.fillStyle(0x0a1020, 1);
        rag.fillRect(dx - 6, fy - doorH, 12, doorH);
        rag.fillStyle(0x16223a, 1);
        rag.fillRect(dx - 3, fy - doorH + 2, 6, doorH - 2);
        rag.fillStyle(0xfde68a, 0.5);
        rag.fillRect(dx - 6, fy - 2, 12, 2);
        rag.fillStyle(0x475569, 1);
        rag.fillRect(dx + 4, fy - doorH, 2, doorH);
        rag.fillStyle(0xc59f54, 1);
        rag.fillRect(dx + 4, fy - doorH + 8, 2, 3);
        rag.fillRect(dx + 4, fy - 12, 2, 3);
      }
    }

    // Ladders: one brass run per shaft at its real span, with a hatch collar at every deck it crosses.
    LADDER_SHAFTS.forEach((shaft, shaftIdx) => {
      const tile = this.ladderTiles[shaftIdx];
      if (!tile) return;
      const topRoom = roomAt(shaft.topDeck, shaft.col);
      const botRoom = roomAt(shaft.bottomDeck, shaft.col);
      if (!topRoom || !botRoom) {
        tile.setVisible(false);
        return;
      }
      const lx = shaft.x - SHIP_ORIGIN_X;
      // Rails poke a little above the top deck's floor so the hatch reads as climbable.
      const topY = this.getDeckFloorLocalY(shaft.topDeck, shaft.x) - 16;
      const botY = floorLocalY(botRoom);
      tile.setPosition(lx, topY).setSize(22, Math.max(8, botY - topY)).setVisible(true);

      if (this.textures.exists('tex_hatch_collar')) {
        for (let low = shaft.bottomDeck; low < shaft.topDeck; low++) {
          const lowRoom = roomAt(low, shaft.col);
          if (!lowRoom) continue;
          this.drawCompSprite(
            {
              id: `hatch_collar_${shaft.col}_${low}`,
              texKey: 'tex_hatch_collar',
              x: lx,
              y: lowRoom.y - 4 - SHIP_ORIGIN_Y + 2,
              targetWidth: 36,
              originX: 0.5,
              originY: 0.5,
            },
            usedCompSprites,
          );
        }
      }
    });
    for (let i = LADDER_SHAFTS.length; i < this.ladderTiles.length; i++) {
      this.ladderTiles[i].setVisible(false);
    }

    // Pulled shutters: a hazard-striped plate over the hatch and a chained-off ladder segment.
    for (const sh of this.sim.shutters) {
      const sx = LADDER_X[sh.col] - SHIP_ORIGIN_X;
      const lowRoom = roomAt(sh.betweenDeckLow, sh.col);
      if (!lowRoom) continue;
      const hatchY = lowRoom.y - 4 - SHIP_ORIGIN_Y;
      const segBotY = floorLocalY(lowRoom);
      // Dim + chain the blocked segment (hatch down to the lower deck's floor)
      fg.fillStyle(0x450a0a, 0.42);
      fg.fillRect(sx - 12, hatchY + 8, 24, Math.max(0, segBotY - hatchY - 8));
      for (let cy = hatchY + 14; cy < segBotY - 6; cy += 12) {
        fg.lineStyle(1.6, 0xfca5a5, 0.85);
        fg.lineBetween(sx - 11, cy, sx + 11, cy + 8);
        fg.lineBetween(sx + 11, cy, sx - 11, cy + 8);
      }
      // Hazard-striped shutter plate across the hatch
      fg.fillStyle(0x991b1b, 1);
      fg.fillRoundedRect(sx - 27, hatchY - 8, 54, 16, 3);
      for (let st = -24; st < 24; st += 10) {
        fg.fillStyle(0xfde047, 0.9);
        fg.fillRect(sx + st, hatchY - 8, 4, 2);
        fg.fillRect(sx + st + 5, hatchY + 6, 4, 2);
      }
      fg.lineStyle(1.6, 0xfef08a, 1);
      fg.strokeRoundedRect(sx - 27, hatchY - 8, 54, 16, 3);
      this.drawLabel(
        `sh_${sh.col}_${sh.betweenDeckLow}`,
        sx,
        hatchY,
        `LOCK ${sh.turnsLeft}T`,
        '#ffffff',
        '7.5px',
        usedLabels,
      );
    }

    // 4. Render the managers (expressive idle breathing, blinks, fidgets, stride & climb).
    //    The simulation already gives every manager their own standing slot in a room.
    const placedTags: Array<{ x: number; y: number }> = [];
    const showIntentTags = !this.rivalPlaybackActive && this.sim.outcome === 'ongoing';

    for (let mIdx = 0; mIdx < this.sim.activeManagerIds.length; mIdx++) {
      const id = this.sim.activeManagerIds[mIdx];
      const m = this.sim.managers[id];
      // Someone whose chopper has not played back yet is still drawn on deck.
      if (m.status === 'escaped' && !this.pendingEscapeIds.has(id)) continue;

      const vMgr = this.visualActors.get(id) ?? {
        deck: m.deck,
        x: m.x,
        walking: false,
        climbing: false,
        swingTimer: 0,
        actionDuration: 0.72,
        actionKind: 'fix',
        landSquashTimer: 0,
        breathPhase: mIdx * 1.55,
        blinkTimer: 0,
        nextBlinkIn: 2.2,
        queuedDoubleBlink: false,
        fidgetTimer: 0,
        fidgetSparked: false,
        nextFidgetIn: 4.0,
        stepFxAccum: 0,
        sweatAccum: 0,
      };
      const mx = vMgr.x - SHIP_ORIGIN_X;
      const floorY = this.getDeckFloorLocalY(vMgr.deck, vMgr.x);

      const prevX = this.lastXMap.get(id) ?? mx;
      if (Math.abs(mx - prevX) > 0.2) {
        this.facingLeftMap.set(id, mx < prevX);
      }
      this.lastXMap.set(id, mx);
      const flipLeft = this.facingLeftMap.get(id) ?? false;
      const flipSign = flipLeft ? -1 : 1;

      const curRm = this.sim.getRoomAt(Math.round(vMgr.deck), vMgr.x);
      const curVisW = curRm ? (this.visualWater.get(curRm.id) ?? 0) : 0;

      // Select crisp multi-frame pixel-art animation pose (including dedicated In-Game Action Moves!)
      let frameSuffix: string;
      let actionLungeX = 0;
      const actDur = Math.max(0.15, vMgr.actionDuration || 0.72);
      const actProg = vMgr.swingTimer > 0 ? 1 - vMgr.swingTimer / actDur : 0;

      if (vMgr.swingTimer > 0.04) {
        const ak = vMgr.actionKind;
        if (ak === 'fix') {
          // 2-beat rhythmic tool windup -> weld/wrench strike!
          const strikeBeat = Math.floor(actProg * 4) % 2 === 1;
          frameSuffix = strikeBeat ? 'act_fix_1' : 'act_fix_0';
          actionLungeX = strikeBeat ? flipSign * 4.5 : -flipSign * 1.5;
        } else if (ak === 'grift' || ak === 'vest') {
          // Triumphant _2.png Hype / Selfie / $TC Offer celebration cycle!
          const hypePulse = Math.floor(actProg * 4) % 2 === 1;
          frameSuffix = hypePulse ? 'act_hype_1' : 'act_hype_0';
        } else if (ak === 'whistleblow') {
          // Forward Git Blame audit reach -> triumphant expose pose!
          frameSuffix = actProg < 0.52 ? 'act_scan' : 'act_hype_0';
          actionLungeX = actProg < 0.52 ? flipSign * 4.0 : 0;
        } else {
          // Sabotage / Grate / Shutter low tactical yank lunge!
          const yankBeat = Math.floor(actProg * 3) % 2 === 0;
          frameSuffix = yankBeat ? 'act_sabotage' : 'fidget_2';
          actionLungeX = yankBeat ? flipSign * 5.0 : 0;
        }
      } else if (vMgr.climbing) {
        frameSuffix = Math.floor(t * 7.2 * Math.sqrt(this.gameSpeed) + mIdx) % 2 === 0 ? 'climb_0' : 'climb_1';
      } else if (vMgr.walking) {
        const walkStepIdx = Math.floor(t * 8.2 * Math.sqrt(this.gameSpeed) + mIdx) % 4;
        frameSuffix = WALK_SEQ[walkStepIdx];
      } else if (vMgr.fidgetTimer > 0) {
        const fp = 1 - vMgr.fidgetTimer / 0.86;
        frameSuffix = fp > 0.25 && fp < 0.76 ? 'fidget_2' : 'fidget_1';
      } else if (vMgr.blinkTimer > 0) {
        frameSuffix = 'blink';
      } else {
        const bIdx = Math.floor(vMgr.breathPhase) % IDLE_BREATHE_SEQ.length;
        frameSuffix = IDLE_BREATHE_SEQ[bIdx];
      }

      // Grounded vertical hop / sway & breathing shadow
      const breathWave = Math.sin((vMgr.breathPhase / IDLE_BREATHE_SEQ.length) * Math.PI * 2);
      const strideHopY =
        vMgr.walking && !vMgr.climbing
          ? Math.abs(Math.sin(t * 8.2 * Math.sqrt(this.gameSpeed) * Math.PI * 0.5 + mIdx)) * 3.0
          : 0;
      const actionHopY =
        vMgr.swingTimer > 0
          ? vMgr.actionKind === 'grift' || vMgr.actionKind === 'vest'
            ? Math.abs(Math.sin(actProg * Math.PI * 2)) * 4.5
            : Math.sin(actProg * Math.PI) * 3.0
          : 0;
      const hoverHopY =
        !vMgr.walking && this.hoveredRivalId === id ? Math.abs(Math.sin(t * 6.5)) * 2.5 : 0;
      const climbSwayX = vMgr.climbing ? Math.sin(t * 7.2 * Math.PI + mIdx) * 1.4 : 0;
      const floodShiverX =
        !vMgr.walking && curRm && curRm.deck < this.sim.maxDeck && curVisW >= 3.0
          ? Math.round(Math.sin(t * 28 + mIdx * 2)) * 0.65
          : 0;

      const totalLiftY = strideHopY + actionHopY + hoverHopY;
      const shadowW = Math.max(20, 30 - totalLiftY * 1.4 - breathWave * 1.5);
      rag.fillStyle(0x050811, Math.max(0.32, 0.62 - totalLiftY * 0.03));
      rag.fillEllipse(mx + climbSwayX + actionLungeX, floorY - 1, shadowW, 8);

      if (m.isPlayer || this.hoveredRivalId === id) {
        const ringPulse = 0.78 + 0.22 * Math.sin(t * 4.5);
        fg.lineStyle(m.isPlayer ? 2.5 : 2.0, m.color, ringPulse);
        fg.strokeEllipse(mx + actionLungeX, floorY - 1, m.isPlayer ? 38 : 35, m.isPlayer ? 9 : 8);
        if (m.isPlayer) {
          fg.lineStyle(1, 0xffffff, 0.65 * ringPulse);
          fg.strokeEllipse(mx + actionLungeX, floorY - 1, 31, 7);
          this.drawSoftLight('player_aura', mx + actionLungeX, floorY - 30, 92, m.color, 0.22, usedLights);
        }
      }

      // Every manager is drawn at the same ~0.8x scale on every deck.
      const mgrHeight = id === 'brian' ? MANAGER_HEIGHT_TALL_PX : MANAGER_HEIGHT_PX;
      const isLocked = this.sim.isManagerSubmergedLocked(id);
      const sp = this.drawHdSprite(
        `mgr_${id}`,
        `spr_${id}_${frameSuffix}`,
        mx + climbSwayX + floodShiverX + actionLungeX,
        floorY - totalLiftY,
        mgrHeight,
        flipLeft,
        isLocked ? 0xfca5a5 : 0xffffff,
        usedSprites,
      );

      // Subtle grounded squash-and-stretch (origin 0.5, 1.0 keeps boots planted on floor!)
      let sxMult = 1.0;
      let syMult = 1.0;
      let rotRad = 0;

      if (vMgr.swingTimer > 0) {
        const sProg = Math.sin(actProg * Math.PI);
        sxMult *= 1 + sProg * 0.03;
        syMult *= 1 + sProg * 0.04;
        rotRad = vMgr.actionKind === 'fix' ? flipSign * Math.sin(actProg * Math.PI * 4) * 0.06 : 0;

        // Live Action Prop Micro-FX right at the character's hands during the action move!
        if (vMgr.actionKind === 'fix' && Math.floor(actProg * 8) % 2 === 1) {
          const arcX = mx + actionLungeX + flipSign * 22;
          const arcY = floorY - mgrHeight * 0.48;
          fg.fillStyle(0xfef08a, 0.95);
          fg.fillCircle(arcX, arcY, 5);
          fg.fillStyle(0x38bdf8, 0.95);
          fg.fillCircle(arcX, arcY, 2.5);
        } else if (vMgr.actionKind === 'grift' && Math.floor(actProg * 6) % 2 === 0) {
          const flashX = mx + flipSign * 18;
          const flashY = floorY - mgrHeight * 0.86;
          fg.fillStyle(0xfef9c3, 0.92);
          fg.fillRect(Math.round(flashX - 4), Math.round(flashY - 1), 8, 2);
          fg.fillRect(Math.round(flashX - 1), Math.round(flashY - 4), 2, 8);
        } else if (vMgr.actionKind === 'whistleblow') {
          const beamX = mx + flipSign * 16;
          const beamY = floorY - mgrHeight * 0.62;
          fg.lineStyle(1.8, 0x38bdf8, 0.85);
          fg.lineBetween(beamX, beamY, beamX + flipSign * 44, beamY - 12);
          fg.lineBetween(beamX, beamY, beamX + flipSign * 44, beamY + 14);
        }
      } else if (vMgr.walking && !vMgr.climbing) {
        const stepBounce = Math.sin(t * 16.4 * Math.sqrt(this.gameSpeed) + mIdx);
        sxMult *= 1 - stepBounce * 0.02;
        syMult *= 1 + stepBounce * 0.025;
        rotRad = flipSign * 0.032;
      } else if (vMgr.landSquashTimer > 0) {
        const lProg = Math.sin((vMgr.landSquashTimer / 0.2) * Math.PI);
        sxMult *= 1 + lProg * 0.04;
        syMult *= 1 - lProg * 0.035;
      }

      sp.setScale(sp.scaleX * sxMult, sp.scaleY * syMult);
      sp.setRotation(rotRad);

      // Wading ocean-blue seafoam ripples around legs when standing in a flooded compartment!
      if (curRm && curRm.deck < this.sim.maxDeck && curVisW >= 0.35) {
        this.waterRenderer.renderWadingRipple(mx, curRm, curVisW, t, mIdx, curRm.y - SHIP_ORIGIN_Y);
      }

      // Clean Single-Line Role Tag above Sprite (zero duplicate $TC — full standings sit in Top-Left Plaque!)
      const activeRanks = this.sim.activeManagerIds
        .filter((mid) => this.sim.managers[mid].status === 'active')
        .sort(
          (a, b) =>
            this.sim.calculateLiveCompBreakdown(b).totalCompK -
            this.sim.calculateLiveCompBreakdown(a).totalCompK,
        );
      const isLeader = activeRanks[0] === id;
      const youBob = m.isPlayer && this.canPlayerAct ? Math.round(Math.sin(t * 4.5) * 1.5) : 0;
      // Rival intent tag ("NEXT: AI Demo") rides directly above the name tag.
      const tele = !m.isPlayer && m.status === 'active' ? this.sim.rivalTelegraphs[id] : undefined;
      const hasIntent = Boolean(tele) && showIntentTags;
      const tagStackH = hasIntent ? 26 : 14;
      let tagY = floorY - mgrHeight - 6 + youBob;
      // Managers standing close together stack their tags instead of overlapping them.
      for (const prev of placedTags) {
        if (Math.abs(prev.x - mx) < 62 && Math.abs(prev.y - tagY) < tagStackH) {
          tagY = prev.y - tagStackH;
        }
      }
      placedTags.push({ x: mx, y: hasIntent ? tagY - 12 : tagY });

      this.drawLabel(
        `mgr_name_${id}`,
        mx,
        tagY,
        m.isPlayer ? `★ YOU` : isLeader ? `#1 ${m.name.toUpperCase()}` : m.name,
        m.isPlayer ? '#fef08a' : RIVAL_PROFILES[id].cssColor,
        '8px',
        usedLabels,
      );
      if (hasIntent && tele) {
        this.drawLabel(
          `mgr_intent_${id}`,
          mx,
          tagY - 12,
          `NEXT: ${tele.icon ? `${tele.icon} ` : ''}${tele.shortLabel}`,
          tele.reachableThisTurn === false ? '#94a3b8' : '#fde68a',
          '7px',
          usedLabels,
        );
      }
    }

    // 5. Render Impact Shockwave Rings & Crisp Core-Lit Pixel Particles
    for (const sw of this.shockwaves) {
      if (sw.life < 0) continue;
      const prog = sw.life / sw.maxLife;
      const curR = sw.startR + (sw.endR - sw.startR) * (1 - Math.pow(1 - prog, 2));
      fg.lineStyle(2.4 * (1 - prog), sw.color, (1 - prog) * 0.9);
      fg.strokeCircle(sw.x, sw.y, curR);
    }

    for (const p of this.particles) {
      const fade = 1 - p.life / p.maxLife;
      const px = Math.round(p.x);
      const py = Math.round(p.y);
      fg.fillStyle(p.color, p.alpha * fade);
      fg.fillRect(px, py, p.size, p.size);
      if (p.coreColor && p.size >= 2.5 && fade > 0.35) {
        fg.fillStyle(p.coreColor, p.alpha * fade);
        fg.fillRect(px + 1, py + 1, Math.max(1, p.size - 2), Math.max(1, p.size - 2));
      }
    }

    // 6. Render Rescue Helicopter when Approaching or Hovering!
    const h = this.sim.helicopter;
    if (h.phase === 'approaching' || h.phase === 'hovering') {
      let hx = this.getHelipadCenterX() - SHIP_ORIGIN_X;
      let hy = helipadRoom.y + 10 - SHIP_ORIGIN_Y + Math.sin(t * 5.2) * 4;
      if (h.phase === 'approaching') {
        hx += 88;
        hy -= 22;
      }

      const padFloorY = helipadRoom.y + helipadRoom.height - 14 - SHIP_ORIGIN_Y;
      const cone = this.drawLightSprite(
        'heli_cone',
        'tex_searchlight_cone',
        hx,
        hy + 4,
        142,
        Math.max(40, padFloorY - hy + 14),
        0xfef08a,
        0.52,
        usedLights,
      );
      cone.setOrigin(0.5, 0).setRotation(Math.sin(t * 2.5) * 0.08);

      if (h.phase === 'hovering') {
        fg.lineStyle(2, 0xfde047, 0.95);
        const sway = Math.sin(t * 4.5) * 3;
        fg.lineBetween(hx - 8, hy - 4, hx - 8 + sway, padFloorY);
        fg.lineBetween(hx + 8, hy - 4, hx + 8 + sway, padFloorY);
        for (let ry = hy + 4; ry < padFloorY; ry += 9) {
          const rSway = sway * ((ry - hy) / Math.max(1, padFloorY - hy));
          fg.lineBetween(hx - 8 + rSway, ry, hx + 8 + rSway, ry);
        }
      }

      const heliSprite = this.drawHdSprite(
        'helicopter_hd',
        'spr_hd_helicopter',
        hx,
        hy + 8,
        80,
        false,
        0xffffff,
        usedSprites,
      );
      heliSprite.setRotation(Math.sin(t * 4) * 0.03);

      // Dual-layer spinning rotor blur + red/green aviation strobes
      const bladeSpan = 82 * Math.abs(Math.cos(t * 34));
      fg.fillStyle(0x94a3b8, 0.45);
      fg.fillRect(hx - 84, hy - 65, 162, 2);
      fg.fillStyle(0xf8fafc, 0.92);
      fg.fillRect(hx - bladeSpan - 4, hy - 65, bladeSpan * 2, 3);

      if (Math.floor(t * 6) % 2 === 0) {
        fg.fillStyle(0xef4444, 0.95);
        fg.fillRect(hx + 66, hy - 48, 3, 3);
      } else {
        fg.fillStyle(0x4ade80, 0.95);
        fg.fillRect(hx - 54, hy - 22, 3, 3);
      }
    }

    this.waterRenderer.endFrame();
    for (const [key, gd] of this.girderPool.entries()) {
      if (!usedGirders.has(key)) gd.setVisible(false);
    }
    for (const [key, pl] of this.pillarPool.entries()) {
      if (!usedPillars.has(key)) pl.setVisible(false);
    }
    for (const [key, bgImg] of this.roomBgPool.entries()) {
      if (!usedRoomBgs.has(key)) bgImg.setVisible(false);
    }
    for (const [key, cImg] of this.compSpritePool.entries()) {
      if (!usedCompSprites.has(key)) cImg.setVisible(false);
    }
    for (const [key, prImg] of this.propPool.entries()) {
      if (!usedProps.has(key)) prImg.setVisible(false);
    }
    for (const [key, sp] of this.spritePool.entries()) {
      if (!usedSprites.has(key)) sp.setVisible(false);
    }
    for (const [key, lt] of this.lightPool.entries()) {
      if (!usedLights.has(key)) lt.setVisible(false);
    }
    for (const [key, lb] of this.labelPool.entries()) {
      if (!key.startsWith('ovl_') && !usedLabels.has(key)) {
        lb.setVisible(false);
      }
    }
  }

  private drawPillar(id: string, x: number, y: number, w: number, h: number, used: Set<string>): void {
    used.add(id);
    let ts = this.pillarPool.get(id);
    if (!ts) {
      ts = this.add.tileSprite(x, y, w, h, 'tex_bulkhead_pillar').setOrigin(0.5, 0);
      this.exteriorShellLayer.add(ts);
      this.pillarPool.set(id, ts);
    }
    ts.setPosition(x, y).setSize(w, h).setVisible(true);
  }

  private drawGirder(id: string, x: number, y: number, w: number, used: Set<string>): void {
    used.add(id);
    let ts = this.girderPool.get(id);
    if (!ts) {
      ts = this.add.tileSprite(x, y, w, 10, 'tex_deck_girder').setOrigin(0, 0);
      this.exteriorShellLayer.add(ts);
      this.girderPool.set(id, ts);
    }
    ts.setPosition(x, y).setSize(w, 10).setVisible(true);
  }

  private drawSoftLight(
    id: string,
    x: number,
    y: number,
    diameter: number,
    tint: number,
    alpha: number,
    used: Set<string>,
  ): Phaser.GameObjects.Image {
    return this.drawLightSprite(id, 'tex_glow_soft', x, y, diameter, diameter, tint, alpha, used);
  }

  private drawLightSprite(
    id: string,
    texKey: string,
    x: number,
    y: number,
    w: number,
    h: number,
    tint: number,
    alpha: number,
    used: Set<string>,
  ): Phaser.GameObjects.Image {
    used.add(id);
    let img = this.lightPool.get(id);
    if (!img) {
      img = this.add.image(x, y, texKey).setBlendMode(Phaser.BlendModes.ADD);
      this.lightLayer.add(img);
      this.lightPool.set(id, img);
    } else if (img.texture.key !== texKey) {
      img.setTexture(texKey);
    }
    img
      .setOrigin(0.5, 0.5)
      .setPosition(x, y)
      .setDisplaySize(w, h)
      .setTint(tint)
      .setAlpha(alpha)
      .setRotation(0)
      .setVisible(true);
    return img;
  }

  private drawRoomBackdrop(
    roomId: string,
    texKey: string,
    x: number,
    y: number,
    w: number,
    h: number,
    flipX: boolean,
    tint: number,
    used: Set<string>,
  ): void {
    used.add(roomId);
    const resolvedKey = this.textures.exists(texKey)
      ? texKey
      : texKey.replace(/^hd_/, '');
    let img = this.roomBgPool.get(roomId);
    if (!img) {
      img = this.add.image(x, y, resolvedKey).setOrigin(0, 0);
      this.roomBgLayer.add(img);
      this.roomBgPool.set(roomId, img);
    } else if (img.texture.key !== resolvedKey) {
      img.setTexture(resolvedKey);
    }
    img.setPosition(x, y).setDisplaySize(w, h).setFlipX(flipX).setTint(tint).setVisible(true);
  }

  private drawCompSprite(spec: CompSpriteSpec, used: Set<string>): Phaser.GameObjects.Image {
    used.add(spec.id);
    const resolvedKey = this.textures.exists(spec.texKey) ? spec.texKey : 'comp_porthole';
    let img = this.compSpritePool.get(spec.id);
    if (!img) {
      img = this.add.image(spec.x, spec.y, resolvedKey);
      this.roomCompLayer.add(img);
      this.compSpritePool.set(spec.id, img);
    } else if (img.texture.key !== resolvedKey) {
      img.setTexture(resolvedKey);
    }

    const src = this.textures.get(resolvedKey).getSourceImage() as {
      width?: number;
      height?: number;
    };
    const natW = Math.max(1, src?.width ?? img.width);
    const natH = Math.max(1, src?.height ?? img.height);
    const scale = spec.targetWidth
      ? spec.targetWidth / natW
      : (spec.targetHeight ?? natH) / natH;

    img
      .setOrigin(spec.originX ?? 0.5, spec.originY ?? 1.0)
      .setPosition(spec.x, spec.y)
      .setScale(scale)
      .setRotation(spec.rotationRad ?? 0)
      .setAlpha(spec.alpha ?? 1)
      .setTint(spec.tint ?? 0xffffff)
      .setVisible(true);
    return img;
  }

  private drawProp(
    id: string,
    texKey: string,
    x: number,
    y: number,
    targetSize: number,
    used: Set<string>,
  ): Phaser.GameObjects.Image {
    used.add(id);
    const hdCandidate = texKey.startsWith('hd_') ? texKey : `hd_${texKey}`;
    const resolvedKey = this.textures.exists(hdCandidate) ? hdCandidate : texKey;
    let img = this.propPool.get(id);
    if (!img) {
      img = this.add.image(x, y, resolvedKey).setOrigin(0.5, 0.5);
      this.propLayer.add(img);
      this.propPool.set(id, img);
    } else if (img.texture.key !== resolvedKey) {
      img.setTexture(resolvedKey);
    }
    const scale = targetSize / Math.max(1, img.height);
    img.setPosition(x, y).setScale(scale).setVisible(true);
    return img;
  }

  private drawHdSprite(
    id: string,
    texKey: string,
    x: number,
    bottomY: number,
    targetHeight: number,
    flipX: boolean,
    tint: number,
    used: Set<string>,
  ): Phaser.GameObjects.Image {
    used.add(id);
    const hdKey = texKey.startsWith('hd_') ? texKey : `hd_${texKey}`;
    const fallbackRe = /_(2|act_[a-z0-9_]+|pass|breathe(?:_\d)?|blink|fidget_\d|climb_\d)$/;
    const hdFallback = hdKey.replace(fallbackRe, '_0');
    const rawFallback = texKey.replace(fallbackRe, '_0');
    const safeKey = this.textures.exists(hdKey)
      ? hdKey
      : this.textures.exists(hdFallback)
        ? hdFallback
        : this.textures.exists(texKey)
          ? texKey
          : rawFallback;
    let img = this.spritePool.get(id);
    if (!img) {
      img = this.add.image(x, bottomY, safeKey).setOrigin(0.5, 1.0);
      this.charLayer.add(img);
      this.spritePool.set(id, img);
    } else if (img.texture.key !== safeKey) {
      img.setTexture(safeKey);
    }
    // Scale relative to base idle height (`_0`) so raised arms on `_2` / `act_hype` never shrink body size!
    const baseSrc = this.textures.exists(hdFallback)
      ? (this.textures.get(hdFallback).getSourceImage() as { height?: number })
      : null;
    const refHeight = baseSrc?.height && baseSrc.height > 10 ? baseSrc.height : img.height;
    const scale = targetHeight / Math.max(1, refHeight);
    img
      .setPosition(x, bottomY)
      .setScale(scale)
      .setFlipX(flipX)
      .setTint(tint)
      .setRotation(0)
      .setVisible(true);
    return img;
  }

  private drawLabel(
    id: string,
    x: number,
    y: number,
    text: string,
    color: string,
    fontSize: string,
    used: Set<string>,
    originX = 0.5,
  ): void {
    used.add(id);
    let lbl = this.labelPool.get(id);
    if (!lbl) {
      lbl = this.add.text(x, y, text, {
        fontFamily: 'JetBrains Mono, monospace',
        fontSize,
        fontStyle: 'bold',
        color,
        backgroundColor: 'rgba(8, 12, 24, 0.86)',
        padding: { x: 4, y: 1.5 },
      });
      this.labelLayer.add(lbl);
      this.labelPool.set(id, lbl);
    } else {
      if (lbl.text !== text) lbl.setText(text);
      lbl.setColor(color);
    }
    lbl.setOrigin(originX, 0.5).setPosition(x, y).setVisible(true);
  }
}
