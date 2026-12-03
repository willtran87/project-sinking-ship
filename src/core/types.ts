export type ManagerId = 'justin' | 'brian' | 'michael' | 'travis';

import type { RoomEdgeKind, ShipCol, StationKind } from './ShipLayout';
export type { RoomEdge, RoomEdgeKind, ShipCol, StationKind } from './ShipLayout';

export type TurnPhase = 'manager_turn' | 'ship_phase' | 'game_over';

export type MatchOutcome =
  | 'ongoing'
  | 'player_escaped'
  | 'player_saved_ship'
  | 'player_outbid_post_exit'
  | 'rival_saved_ship'
  | 'player_scapegoated'
  | 'ship_sunk';

export type CpuAgendaId = 'vibe_sprinter' | 'parachute_whale' | 'turnaround_loyalist';

export type PerkId =
  | 'thought_leader_podcast'
  | 'servant_leadership'
  | 'raci_ninja'
  | 'golden_handcuffs'
  | 'skip_level_snitch'
  | 'crisis_pr_retainer'
  | 'overcaffeinated_seniors'
  | 'executive_fast_track'
  | 'zero_inbox_trophy'
  | 'incident_airpods'
  | 'lounge_black_card'
  | 'burner_github'
  | 'strict_linter_ci'
  | 'combo_architect'
  | 'storm_chaser';

export type GadgetId =
  | 'bilge_vacuum'
  | 'viral_embargo'
  | 'poach_hook'
  | 'mag_clamp'
  | 'nitro_brew'
  | 'remote_detonator'
  | 'vip_pass';

export type DeckKitId =
  | 'clean_savior'
  | 'ai_hypefluencer'
  | 'hostile_takeover'
  | 'exec_insider';

export type LootItemId = 'patch_kit' | 'offer_wire' | 'reorg_memo';

export type CpuPersonaId = 'sprinter' | 'whale' | 'bomber' | 'hunter' | 'auditor';

export type VoyageEventId = 'bounty_leader' | 'rogue_swell' | 'investor_fomo' | 'fire_drill';

export type CareerDifficulty = 'standard' | 'sev1' | 'sev0';

export type ShipSpecialRuleId =
  | 'classic'
  | 'deck1_bulkhead'
  | 'dual_crates'
  | 'volatile_demos'
  | 'storm_surge';

export type MutatorId =
  | 'none'
  | 'hackathon_friday'
  | 'soc2_audit'
  | 'rto_storm'
  | 'zirp_hangover';

export type BadgeKind = 'hype' | 'impact' | 'network';

export type DeckCardId =
  | 'root_cause_patch'
  | 'bilge_overdrive'
  | 'refactor_sprint'
  | 'dry_deck_bonus'
  | 'full_stack_overhaul'
  | 'ship_ai_demo'
  | 'keynote_deck'
  | 'ai_wrapper_hack'
  | 'double_keynote'
  | 'unicorn_keynote'
  | 'exec_coffee_chat'
  | 'code_audit'
  | 'backchannel_ref'
  | 'poach_rival_offer'
  | 'boardroom_coup'
  | 'flush_grate'
  | 'reorg_ticket'
  | 'calendar_blockade'
  | 'helipad_bump'
  | 'hostile_reorg'
  | 'fire_pole'
  | 'sprint_dash'
  | 'skeleton_key'
  | 'calendar_hijack';

/** ON-SITE: stand in the target room. REACH 1: your room or one next to it. REMOTE: anywhere. */
export type CardRange = 'onsite' | 'reach1' | 'remote';

export interface DeckCardChip {
  label: string;
  tone: 'water' | 'mult' | 'cash' | 'badge' | 'hazard' | 'step';
}

export interface DeckCardDef {
  id: DeckCardId;
  name: string;
  category: 'fix' | 'hype' | 'network' | 'sabotage';
  apCost: number;
  range: CardRange;
  /** Pure movement / tempo trick: targets your own room and has no room effect. */
  selfTarget?: boolean;
  badgeGranted: BadgeKind | null;
  icon: string;
  shortRule: string;
  statChips: DeckCardChip[];
  targetTag: string;
}

export interface GadgetDef {
  id: GadgetId;
  name: string;
  icon: string;
  shortLabel: string;
  description: string;
  cooldownTurns: number; // 0 if charge-based
  maxCharges: number; // 0 if cooldown-based
  unlockedByDefault: boolean;
  unlockHint?: string;
}

export interface DeckKitDef {
  id: DeckKitId;
  name: string;
  icon: string;
  tagline: string;
  cards: DeckCardId[];
}

export interface LootItemDef {
  id: LootItemId;
  name: string;
  icon: string;
  shortEffect: string;
}

export interface CpuPersonaDef {
  id: CpuPersonaId;
  name: string;
  icon: string;
  shortTag: string;
  preferredGadget: GadgetId;
}

export interface PlayerLoadout {
  gadgetId: GadgetId;
  deckKitId: DeckKitId;
  customDeckCards?: DeckCardId[];
  startingPerkId: PerkId;
  shuffleRooms: boolean;
  difficulty?: CareerDifficulty;
}

export interface HandCardInstance {
  uid: string;
  cardId: DeckCardId;
  played: boolean;
  upgraded?: boolean;
  pinned?: boolean;
}

export interface PerkDef {
  id: PerkId;
  name: string;
  relicIcon: string;
  tagline: string;
  description: string;
  costCashK: number;
  unlockedByDefault?: boolean;
  unlockHint?: string;
}

export interface MutatorDef {
  id: MutatorId;
  name: string;
  flavorQuote: string;
  description: string;
}

export const MAX_ROOM_WATER = 4;

export type CrisisKind = 'sev1_leak' | 'p0_ticket' | 'ai_demo_bomb';

export interface RoomCrisis {
  id: string;
  kind: CrisisKind;
  title: string;
  turnsLeft: number;
  ownerId: ManagerId | null;
}

export type RoomPatchState = 'none' | 'patched' | 'reinforced';

export interface LatentAiDefect {
  authorId: ManagerId;
  turnsLeft: number;
}

export interface RoomState {
  id: string;
  name: string;
  shortName: string;
  systemName: string;
  deck: number;
  col: ShipCol;
  stationKind: StationKind;
  x: number;
  y: number;
  width: number;
  height: number;
  ownerId: ManagerId | null;
  water: number;
  crisis: RoomCrisis | null;
  forecastCrisis: CrisisKind | null;
  /** Leak scheduled two rounds out. Hidden unless a manager read the Captain's Log this round. */
  deepForecast?: CrisisKind | null;
  patchState?: RoomPatchState;
  patchedBy?: ManagerId | null;
  latentDefect?: LatentAiDefect | null;
  shieldReady?: boolean;
  lootCrate?: LootItemId | null;
  hasDrainValve?: boolean;
  bulkheadClosed: boolean;
  bulkheadTurnsLeft: number;
  grateOpenTurns: number;
  hasBilgePump: boolean;
}

export interface VestingCliff {
  sprint: number;
  label: string;
  bonusK: number;
  unlocked: boolean;
}

export interface ScheduledChopper {
  chopperNumber: number;
  arrivalSprint: number;
  title: string;
  bonusK: number;
  departed: boolean;
  winnerId: ManagerId | null;
}

export interface CompBreakdown {
  baseOfferK: number;
  chopperBonusK: number;
  effectiveBaseK: number;
  mult: number;
  lastChopperMult: number;
  perkMult: number;
  finalMult: number;
  totalCompK: number;
  signingCashK: number;
}

export interface ShipWaypoint {
  deck: number;
  x: number;
  roomId: string;
}

export type RivalPlannedActionKind =
  | 'fix_room'
  | 'ai_shortcut_room'
  | 'demo_room'
  | 'lounge_call'
  | 'audit_demo'
  | 'flush_grate'
  | 'reorg_crisis'
  | 'helipad'
  | 'station'
  | 'grab_crate'
  | 'reposition';

export interface RivalTelegraph {
  managerId: ManagerId;
  /** MP the rival needs to reach the target from where they stand. */
  mpCost?: number;
  /** True when the rival can reach AND act on the target during their next turn. */
  reachableThisTurn?: boolean;
  targetRoomId: string;
  targetDeck: number;
  targetX: number;
  waypoints: ShipWaypoint[];
  actionKind: RivalPlannedActionKind;
  shortLabel: string;
  icon: string;
}

export interface RoomTargetPreview {
  roomId: string;
  /** Playable right now from where the player stands. */
  valid: boolean;
  /** Not in range yet, but the player can walk into range with the MP they have (playHandCard auto-walks). */
  validAfterMove: boolean;
  /** Would be a legal target if the player were in range (ignores MP/AP). */
  legalTarget: boolean;
  /** MP needed to get into range (0 when already in range; 99 when unreachable). */
  mpCost: number;
  /** Room the player would walk to before playing (their own room when already in range). */
  approachRoomId: string;
  range: CardRange;
  /** @deprecated alias of mpCost */
  stepCost: number;
  totalApCost: number;
  waterBefore: number;
  waterAfter: number;
  secondaryRoomId?: string;
  secondaryWaterBefore?: number;
  secondaryWaterAfter?: number;
  headline: string;
  rewardText: string;
  badgeUnlocked?: BadgeKind | null;
  isDanger?: boolean;
}

export interface PortfolioBadges {
  hype: boolean;
  impact: boolean;
  network: boolean;
}

export interface PortfolioBadgeTiers {
  hype: 0 | 1 | 2;
  impact: 0 | 1 | 2;
  network: 0 | 1 | 2;
}

export interface VoyageMedal {
  id:
    | 'dry_boots'
    | 'hostile_outbidder'
    | 'iron_nerves'
    | 'whistleblower'
    | 'turnaround_savior'
    | 'git_blame_detective'
    | 'clean_getaway';
  name: string;
  icon: string;
  bonusCashK: number;
  reason: string;
}

export interface ManagerState {
  id: ManagerId;
  name: string;
  archetype: string;
  color: number;
  cssColor: string;
  portraitKey: string;
  isPlayer: boolean;
  deck: number;
  x: number;
  roomId: string;
  /** Move Points left this turn. */
  mp: number;
  maxMp: number;
  ap: number;
  maxAp: number;
  badges: PortfolioBadges;
  badgeTiers: PortfolioBadgeTiers;
  exposedTurns: number;
  agenda?: CpuAgendaId;
  burnerUsed?: boolean;
  baseOfferK: number;
  mult: number;
  gadgetId: GadgetId;
  gadgetCooldown: number;
  gadgetChargesLeft: number;
  embargoActive: boolean;
  heldLoot: LootItemId | null;
  personaId?: CpuPersonaId;
  cpuPerkId?: PerkId | null;
  loungeFreeUsed?: boolean;
  recruiterCalledThisSprint: boolean;
  submergedPenaltyCount: number;
  allHandsCharges: number;
  drenchedNextSprint: boolean;
  /** Staked a Helipad seat (Station Action). Cleared when they leave the Helipad. */
  seatStaked: boolean;
  /** Fire Pole: ladder slides down cost 0 MP for the rest of this turn. */
  firePoleActive: boolean;
  /** Skeleton Key: ignore pulled shutters / closed bulkheads for the rest of this turn. */
  skeletonKeyActive: boolean;
  /** Used the Galley Double Shot this turn. */
  doubleShotUsed: boolean;
  /** Action categories used so far this turn (drives the Cross-Functional combo). */
  turnCategories?: string[];
  /** Elite rival (later ships): +1 MP per turn and a better earn rate. */
  elite?: boolean;
  declinedChopperCount: number;
  status: 'active' | 'escaped' | 'sunk';
  escapedChopperIndex: number | null;
  compEarnedK: number;
  compBreakdown: CompBreakdown | null;
  grudge: boolean;
  intentLabel: string;
  bark: string;
  barkTurns: number;
  stats: {
    realFixes: number;
    aiDemos: number;
    ticketsReassigned: number;
    demosBurst: number;
    shuttersPulled: number;
    whistleblows: number;
    bails: number;
    cratesSnatched?: number;
  };
}

export interface StairShutter {
  col: ShipCol;
  betweenDeckLow: number;
  turnsLeft: number;
  pulledBy: ManagerId;
}

export interface HelicopterState {
  phase: 'idle' | 'approaching' | 'hovering' | 'exhausted';
  chopperNumber: number;
  totalChoppers: number;
  arrivalSprint: number;
  turnsLeft: number;
  bonusCompK: number;
  offerTitle: string;
}

export interface ActiveVoyageEvent {
  id: VoyageEventId;
  title: string;
  detail: string;
  turnsLeft: number;
}

export interface FeedEvent {
  id: number;
  kind: 'slack' | 'linkedin' | 'alert' | 'reorg' | 'pagerduty' | 'vest';
  speaker: string;
  portraitKey?: string;
  text: string;
  sprint: number;
}

export type MoveTravelKind = 'door' | 'ladder_up' | 'ladder_down' | 'walk';

export interface PathSegment {
  fromRoomId: string;
  toRoomId: string;
  travel: MoveTravelKind;
  edgeKind: RoomEdgeKind | null;
  /** MP for this segment, including wading into `toRoomId`. */
  mpCost: number;
  /** Portion of mpCost caused by wading. */
  wadeCost: number;
  /** World points to animate through for this segment. */
  waypoints: Array<{ deck: number; x: number }>;
}

export interface TurnLogEntry {
  id: number;
  round: number;
  managerId: ManagerId;
  text: string;
}

export type SimAnimEvent =
  | {
      /** Instant relocation (VIP hop, getting bumped). Walking uses `move_step`. */
      type: 'move';
      actorId: ManagerId;
      waypoints: Array<{ deck: number; x: number }>;
    }
  | {
      /** One room-to-room segment of a walk (or an in-room shuffle when travel === 'walk'). */
      type: 'move_step';
      actorId: ManagerId;
      fromRoomId: string;
      toRoomId: string;
      travel: MoveTravelKind;
      mpCost: number;
      mpLeft: number;
      waypoints: Array<{ deck: number; x: number }>;
    }
  | {
      type: 'round_start';
      round: number;
      turnOrder: ManagerId[];
    }
  | {
      type: 'turn_start';
      managerId: ManagerId;
      round: number;
      isPlayer: boolean;
      /** Rival's freshly recomputed intent for this turn. */
      intentLabel?: string;
      /** Set when the rival's announced target was taken and they had to change plan. */
      rerouted?: boolean;
    }
  | {
      type: 'turn_end';
      managerId: ManagerId;
      round: number;
      /** One-line ticker summary, e.g. "Brian · 3 MP → AI Lounge · AI Demo +$180K". */
      logText?: string;
    }
  | {
      type: 'ship_phase_start';
      round: number;
    }
  | {
      type: 'action_fx';
      actorId: ManagerId;
      deck: number;
      x: number;
      fxKind: 'fix' | 'grift' | 'sabotage' | 'whistleblow' | 'splash' | 'shutter' | 'vest' | 'station';
      popText: string;
      popColor: string;
      relicPing?: PerkId;
      rewardChip?: {
        kind: 'cash' | 'mult' | 'stamp';
        label: string;
      };
    }
  | {
      type: 'leak_tick_batch';
      ticks: Array<{
        roomId: string;
        deck: number;
        x: number;
        deltaWater: number;
      }>;
    }
  | {
      type: 'explosion';
      roomId: string;
      deck: number;
      x: number;
      label: string;
    }
  | {
      type: 'chopper_escape';
      managerId: ManagerId;
      compK: number;
      offerTitle: string;
      outbidLosers?: ManagerId[];
    };

export interface ShipConfig {
  index: number;
  id: string;
  name: string;
  subtitle: string;
  decks: number;
  opponentCount: number;
  startBaseOfferK: number;
  specialRule: ShipSpecialRuleId;
  specialRuleLabel: string;
  quotaCompK?: number;
  chopperSchedule: Array<{ chopperNumber: number; arrivalSprint: number; title: string; bonusK: number }>;
  cliffs: Array<{ sprint: number; label: string; bonusK: number }>;
  description: string;
}

export interface CareerRunState {
  playerId: ManagerId;
  loadout: PlayerLoadout;
  difficulty: CareerDifficulty;
  upgradedCards: DeckCardId[];
  removedCards: DeckCardId[];
  gadgetOverclocks: number;
  pipPenaltyNextShip: boolean;
  pendingMutatorId: MutatorId | null;
  currentShipIndex: number;
  totalCompK: number;
  signingCashK: number;
  bonusShutters: number;
  perks: PerkId[];
  grudgeHolders: ManagerId[];
  shipsCleared: number;
  totalGrifts: number;
  totalRealFixes: number;
  totalEngineersBurned: number;
  lastVoyageMedals: VoyageMedal[];
  history: Array<{
    shipName: string;
    sprintsSurvived: number;
    escapedOrder: ManagerId[];
    sunkManager: ManagerId | null;
    playerCompK: number;
    offerTitle: string;
  }>;
}
