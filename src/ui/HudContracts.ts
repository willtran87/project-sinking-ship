/**
 * Shared contract between the Phaser scene (ShipPlayScene) and the DOM HUD
 * (HudController). The scene builds these payloads; the HUD renders them.
 * Neither side should depend on the other's internals: only on this file and on
 * the public GameSimulation API.
 */
import type { GameSimulation, StationInfo } from '../core/GameSimulation';
import type { DeckCardId, ManagerId, RoomState, RoomTargetPreview } from '../core/types';

/** Animation speed presets (1x, 2x, 4x). Applies to rival turns and the ship phase too. */
export type GameSpeedPreset = 1 | 2 | 4;

// ==================== Scene -> HUD ====================

/** Hover tooltip for a room: what it costs to get there and what happens if you click. */
export interface HoverInspectPayload {
  room: RoomState | null;
  /** Preview for the currently selected hand card on this room (null when no card is selected). */
  preview: RoomTargetPreview | null;
  cardName: string | null;
  /** MP to walk to this room (0 when standing in it, null when no room / unreachable). */
  mpCost: number | null;
  /** Hustles (1 AP -> +2 MP) needed to cover an MP shortfall. 0 = affordable now, 99 = not possible this turn. */
  hustlesNeeded: number;
  /** The player can start walking toward it right now with the MP they have. */
  canMove: boolean;
  /** One-line summary, e.g. "3 MP → AI Demo 1 AP · +$180K HYPE". Empty when nothing to say. */
  summaryTag: string;
}

/** Where a room sits on screen (percent of the viewport), so DOM chips can be pinned to it. */
export interface WorldRoomAnchor {
  centerXPct: number;
  bottomRailYPct: number;
  topYPct: number;
  /** X of this room's ladder shaft, or of its centre when the column has no ladder on this deck. */
  ladderXPct: number;
  leftXPct: number;
  rightXPct: number;
  isHovered: boolean;
  /** MP for the player to walk here (0 = standing here, 99 = cut off). */
  mpCost: number;
  /** 'here' | reachable with current MP | reachable only by Hustling | not this turn. */
  reach: 'here' | 'now' | 'hustle' | 'none';
}

export interface WorldHudAnchorsPayload {
  helipadGantry: { xPct: number; yPct: number };
  keelHullPlaque: { xPct: number; yPct: number };
  rooms: Record<string, WorldRoomAnchor>;
  hasActiveCardPreview: boolean;
}

export interface RoomQuickMenuOption {
  handUid: string;
  cardId: DeckCardId;
  /**
   * `valid` = playable from where the player stands; `validAfterMove` = the player will
   * walk into range first (costs `mpCost` MP); otherwise show it disabled with `rewardText`
   * (which then reads like "Needs 6 🥾 (you have 4)").
   */
  preview: RoomTargetPreview;
}

/** Click menu for a room: walk, Station Action, the three leak choices, and playable cards. */
export interface RoomQuickMenuPayload {
  room: RoomState;
  anchorXPercent: number;
  anchorYPercent: number;
  playerMp: number;
  playerAp: number;
  /** The player can start walking toward this room now (may be a partial move). */
  canWalk: boolean;
  /** Full MP cost of the walk (0 when already here, 99 when cut off). */
  walkMpCost: number;
  /** 0 = whole walk affordable now, n = Hustles needed, 99 = cannot get there this turn. */
  walkHustlesNeeded: number;
  /** This room's Station Action (null only if the room somehow has none). */
  station: StationInfo | null;
  playableCards: RoomQuickMenuOption[];
  /** Fix it Right / AI Patch / Git Blame. Undefined for Deck 4 rooms (they never flood). */
  dilemma?: ReturnType<GameSimulation['getDirectRoomDilemmaOptions']>;
  patchSummary?: string;
}

/** What the top-centre turn banner plaque should say right now (driven by animation playback). */
export interface TurnBannerState {
  kind: 'player_turn' | 'rival_turn' | 'ship_phase' | 'round_start';
  round: number;
  /** Set for player_turn / rival_turn. */
  managerId?: ManagerId;
  /** Rival's freshly recomputed intent, e.g. "AI Demo". */
  intentLabel?: string;
  /** The rival's announced target was taken: show a short RE-ROUTING bark. */
  rerouted?: boolean;
  /** Initiative order for the round (round_start only). */
  turnOrder?: ManagerId[];
}

/** One line for the rival turn ticker, e.g. "Brian · 3 MP → AI Lounge · AI Demo +$180K". */
export interface TurnLogLine {
  managerId: ManagerId;
  round: number;
  text: string;
}

/**
 * Callback properties the scene exposes (main.ts wires them to the HUD).
 * All are optional/nullable on the scene and must be null-checked before calling.
 */
export interface SceneToHudHooks {
  onHudSync: ((sim: GameSimulation, isAnimating: boolean) => void) | null;
  onHoverInspect: ((info: HoverInspectPayload | null) => void) | null;
  onRoomQuickMenu: ((payload: RoomQuickMenuPayload | null) => void) | null;
  onWorldAnchorsSync: ((anchors: WorldHudAnchorsPayload) => void) | null;
  /** Fired as playback reaches each turn_start / ship_phase_start / round_start event. */
  onTurnBanner: ((state: TurnBannerState) => void) | null;
  /** Fired as playback reaches a rival's turn_end. `null` clears the ticker (new voyage). */
  onTurnLogLine: ((line: TurnLogLine | null) => void) | null;
  /** True while rival turns / the ship phase are being played back (show the Skip button). */
  onRivalPlaybackChange: ((active: boolean) => void) | null;
  /**
   * End Turn was pressed with AP still unspent: show a warning on the End Turn button.
   * Pressing End Turn again within a few seconds ends the turn anyway. `null` clears it.
   */
  onEndTurnWarning: ((info: { apLeft: number; mpLeft: number } | null) => void) | null;
}

// ==================== HUD -> Scene ====================

/**
 * Public scene methods the HUD's callbacks are wired to in main.ts.
 * (Existing ones keep their names; `requestUseStation` and `skipRivalPlayback` are new.)
 */
export interface HudToSceneActions {
  /** End Turn. Warns first (onEndTurnWarning) if AP is unspent; a second call confirms. */
  requestEndSprint(): void;
  requestUndo(): void;
  requestResetSprint(): void;
  /** Hustle: 1 AP -> +2 MP. */
  requestHustle(): void;
  walkToRoom(roomId: string): void;
  walkToHelipad(): void;
  /** Use the Station Action of a room (walks there first when MP allows). */
  requestUseStation(roomId: string): void;
  playCardDirectlyOnRoom(handUid: string, roomId: string): void;
  executeDirectRoomChoice(kind: 'principled' | 'shortcut' | 'blame', roomId: string): void;
  requestPledgeSaveShip(): void;
  requestUseGadget(): void;
  requestUseLoot(): void;
  requestTogglePinCard(handUid?: string): void;
  selectOrToggleHandCard(handUid: string): void;
  cancelHandSelection(): void;
  /** Jump straight to the end of rival-turn / ship-phase playback. */
  skipRivalPlayback(): void;
  cycleGameSpeed(): GameSpeedPreset;
}
