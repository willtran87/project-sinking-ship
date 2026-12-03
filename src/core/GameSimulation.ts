import {
  CAMPAIGN_SHIPS,
  CPU_PERSONA_CATALOG,
  CRISIS_TITLES,
  DECK_CARD_CATALOG,
  DECK_KIT_CATALOG,
  DEFAULT_MANAGER_LOADOUTS,
  DIFFICULTY_CATALOG,
  GADGET_CATALOG,
  LOOT_ITEM_CATALOG,
  MUTATOR_CATALOG,
  PERK_CATALOG,
  RIVAL_PROFILES,
  ROOM_SYSTEM_CATALOG,
} from '../content/satire';
import { RivalAIController } from './RivalAI';
import {
  AP_PER_TURN,
  DOUBLE_SHOT_MP,
  HUSTLE_MP,
  LADDER_X,
  MP_COST_DOOR,
  MP_COST_LADDER_DOWN,
  MP_COST_LADDER_UP,
  MP_PER_TURN,
  ROOM_DEFS,
  ROOM_H,
  ROOM_W,
  TOP_DECK,
  WADE_MP_BY_WATER,
  clampLadderLowDeck,
  getRoomNeighbors,
  ladderExists,
  roomXForCol,
  roomYForDeck,
} from './ShipLayout';
import {
  ActiveVoyageEvent,
  BadgeKind,
  CardRange,
  CareerDifficulty,
  CompBreakdown,
  CpuAgendaId,
  CpuPersonaId,
  CrisisKind,
  DeckCardId,
  FeedEvent,
  GadgetId,
  HandCardInstance,
  HelicopterState,
  LootItemId,
  MAX_ROOM_WATER,
  ManagerId,
  ManagerState,
  MatchOutcome,
  MutatorDef,
  MutatorId,
  PathSegment,
  PerkId,
  PortfolioBadgeTiers,
  PortfolioBadges,
  RivalTelegraph,
  RoomState,
  RoomTargetPreview,
  ScheduledChopper,
  ShipCol,
  ShipConfig,
  ShipWaypoint,
  SimAnimEvent,
  StairShutter,
  StationKind,
  TurnLogEntry,
  TurnPhase,
  VestingCliff,
  VoyageEventId,
  VoyageMedal,
} from './types';

export class SeededRng {
  public s: number;
  constructor(seed: number) {
    this.s = seed % 2147483647;
    if (this.s <= 0) this.s += 2147483646;
  }
  next(): number {
    this.s = (this.s * 16807) % 2147483647;
    return (this.s - 1) / 2147483646;
  }
  range(min: number, max: number): number {
    return min + this.next() * (max - min);
  }
  int(min: number, max: number): number {
    return Math.floor(this.range(min, max + 1));
  }
  pick<T>(arr: readonly T[]): T {
    return arr[Math.floor(this.next() * arr.length)];
  }
  shuffle<T>(arr: readonly T[]): T[] {
    const out = [...arr];
    for (let i = out.length - 1; i > 0; i--) {
      const j = Math.floor(this.next() * (i + 1));
      [out[i], out[j]] = [out[j], out[i]];
    }
    return out;
  }
}

export interface SimOptions {
  shipIndex: number;
  playerId?: ManagerId;
  mutatorId?: MutatorId;
  difficulty?: CareerDifficulty;
  playerPerks?: PerkId[];
  playerGadgetId?: GadgetId;
  gadgetOverclocks?: number;
  pipPenalty?: boolean;
  playerDeckCards?: DeckCardId[];
  upgradedCards?: DeckCardId[];
  shuffleRooms?: boolean;
  grudgeHolders?: ManagerId[];
  bonusShutters?: number;
  seed?: number;
}

export interface PathResult {
  reachable: boolean;
  blocked: boolean;
  /** Total Move Points for the whole route (99 when unreachable). */
  mpCost: number;
  /** @deprecated alias of mpCost */
  totalStepCost: number;
  /** Room-to-room legs, each with its own MP cost. */
  segments: PathSegment[];
  waypoints: ShipWaypoint[];
}

export interface PathOptions {
  /** Ignore pulled shutters / closed bulkheads (Skeleton Key). Defaults to the manager's own flag. */
  ignoreLocks?: boolean;
  /** Ladder slides down cost 0 MP (Fire Pole). Defaults to the manager's own flag. */
  freeSlides?: boolean;
  /** Path from this room instead of the manager's current room. */
  fromRoomId?: string;
}

export interface ReachableRoom {
  roomId: string;
  mpCost: number;
  /** Reachable with the MP budget as given. */
  inBudget: boolean;
  /** Only reachable by converting AP into MP with Hustle. */
  needsHustle: boolean;
  hustlesNeeded: number;
}

export interface StationInfo {
  roomId: string;
  kind: StationKind;
  label: string;
  icon: string;
  apCost: number;
  /** MP to walk there (0 when on site). */
  mpCost: number;
  onSite: boolean;
  /** Allowed by the rules this round (not claimed, has a target), ignoring MP/AP. */
  legal: boolean;
  /** Usable right now (on site, or walkable with current MP) with the AP on hand. */
  available: boolean;
  /** Why it is unavailable (empty when available). */
  blockedReason: string;
  claimedBy: ManagerId | null;
  rewardText: string;
  tradeoff: string;
  /** Room the effect lands on when it is not the station room itself. */
  targetRoomId?: string;
}

export interface MoveAffordability {
  canAfford: boolean;
  mpCost: number;
  mpAvailable: number;
  /** Hustles (1 AP -> +2 MP each) needed to cover the shortfall. */
  hustlesNeeded: number;
  hustleApNeeded: number;
  /** @deprecated */
  freeStepsUsed: number;
}

export interface CardDisplaySummary {
  primaryPill: string;
  primaryTone: 'water' | 'hazard' | 'step';
  cashPill: string;
  apCost: number;
  range: CardRange;
  /** 'ON-SITE' | 'REACH 1' | 'REMOTE' | 'SELF' for the cost chip, e.g. "1 AP · ON-SITE". */
  rangeLabel: string;
  badgeNeeded: BadgeKind | null;
  goldSealAvailable: boolean;
  recommended: boolean;
  recommendLabel: string;
  hintText: string;
  upgraded: boolean;
}

interface SimSnapshot {
  sprint: number;
  phase: TurnPhase;
  turnOrder: ManagerId[];
  activeTurnIdx: number;
  stationClaims: Record<string, ManagerId>;
  initiativeClaims: ManagerId[];
  captainsLogSeenBy: ManagerId[];
  finalStandTurnsLeft: number;
  outcome: MatchOutcome;
  sunkScapegoatId: ManagerId | null;
  saviorWinnerId: ManagerId | null;
  outbidByRivalId: ManagerId | null;
  escapedOrder: ManagerId[];
  rooms: RoomState[];
  managers: Record<ManagerId, ManagerState>;
  playerHand: HandCardInstance[];
  drawPile: DeckCardId[];
  discardPile: DeckCardId[];
  shutters: StairShutter[];
  cliffs: VestingCliff[];
  scheduledChoppers: ScheduledChopper[];
  helicopter: HelicopterState;
  activeEvent: ActiveVoyageEvent | null;
  feed: FeedEvent[];
  rivalTelegraphs: Record<string, RivalTelegraph>;
  globalFlood: number;
  shipTiltDeg: number;
  nextEntityId: number;
  rngState: number;
}

/** Ladder shaft X per column (west, center, east). */
export const STAIR_COLS = [LADDER_X[0], LADDER_X[1], LADDER_X[2]] as const;

const NO_PATH: PathResult = {
  reachable: false,
  blocked: true,
  mpCost: 99,
  totalStepCost: 99,
  segments: [],
  waypoints: [],
};

export class GameSimulation {
  public readonly shipConfig: ShipConfig;
  public readonly playerId: ManagerId;
  public readonly mutator: MutatorDef;
  public readonly difficulty: CareerDifficulty;
  public readonly gadgetOverclocks: number;
  public readonly playerPerks: Set<PerkId>;
  public readonly upgradedCards: Set<DeckCardId>;
  public readonly playerDeckList: DeckCardId[];
  public readonly rng: SeededRng;

  /** Current round (historically called "sprint"; `round` is an alias). */
  public sprint = 1;
  public phase: TurnPhase = 'manager_turn';
  /** Initiative order for the current round. */
  public turnOrder: ManagerId[] = [];
  /** Index into `turnOrder` of the manager whose turn it is. */
  public activeTurnIdx = 0;
  /** Station room id -> manager who claimed its once-per-round action this round. */
  public stationClaims: Record<string, ManagerId> = {};
  /** Managers who jump to the front of next round's initiative (most recent claim first). */
  public initiativeClaims: ManagerId[] = [];
  /** Managers who read the Captain's Log this round (they can see `deepForecast`). */
  public captainsLogSeenBy: ManagerId[] = [];
  /** Last rival actions for the HUD ticker (newest first). */
  public turnLog: TurnLogEntry[] = [];
  /** Tests / tools can switch rival turns off so only the ship phase runs. */
  public rivalAutoplayEnabled = true;
  public finalStandTurnsLeft = 0;
  public outbidCountOnEscape = 0;
  public shortcutsCaughtByPlayer = 0;
  public outcome: MatchOutcome = 'ongoing';
  public sunkScapegoatId: ManagerId | null = null;
  public saviorWinnerId: ManagerId | null = null;
  public outbidByRivalId: ManagerId | null = null;
  public postExitLog: string[] = [];
  public escapedOrder: ManagerId[] = [];

  public rooms: RoomState[] = [];
  public managers: Record<ManagerId, ManagerState> = {} as Record<ManagerId, ManagerState>;
  public activeManagerIds: ManagerId[] = [];
  public playerHand: HandCardInstance[] = [];
  public drawPile: DeckCardId[] = [];
  public discardPile: DeckCardId[] = [];
  public shutters: StairShutter[] = [];
  public cliffs: VestingCliff[] = [];
  public scheduledChoppers: ScheduledChopper[] = [];
  public helicopter!: HelicopterState;
  public activeEvent: ActiveVoyageEvent | null = null;
  public pauseLeaksNextTurn = false;
  public feed: FeedEvent[] = [];
  public rivalTelegraphs: Record<string, RivalTelegraph> = {};

  public globalFlood = 0;
  public shipTiltDeg = 0;

  private nextEntityId = 1;
  private sprintStartSnapshot: SimSnapshot | null = null;
  private undoStack: SimSnapshot[] = [];

  constructor(opts: SimOptions) {
    this.shipConfig = CAMPAIGN_SHIPS[Math.max(0, Math.min(CAMPAIGN_SHIPS.length - 1, opts.shipIndex))];
    this.playerId = opts.playerId ?? 'justin';
    this.mutator =
      MUTATOR_CATALOG.find((m) => m.id === (opts.mutatorId ?? 'none')) ?? MUTATOR_CATALOG[0];
    this.difficulty = opts.difficulty ?? 'standard';
    this.gadgetOverclocks = opts.gadgetOverclocks ?? 0;
    this.playerPerks = new Set(opts.playerPerks ?? []);
    this.upgradedCards = new Set(opts.upgradedCards ?? []);
    this.rng = new SeededRng(opts.seed ?? Math.floor(Math.random() * 9999999));

    const defaultKit = DEFAULT_MANAGER_LOADOUTS[this.playerId];
    this.playerDeckList =
      opts.playerDeckCards && opts.playerDeckCards.length >= 6
        ? [...opts.playerDeckCards]
        : [...DECK_KIT_CATALOG[defaultKit.deckKitId].cards];

    // Randomize opponent order across runs so matchups always feel fresh!
    const allOthers: ManagerId[] = (['brian', 'justin', 'travis', 'michael'] as ManagerId[]).filter(
      (id) => id !== this.playerId,
    );
    const shuffledOpponents = this.rng.shuffle(allOthers).slice(0, this.shipConfig.opponentCount);
    this.activeManagerIds = [this.playerId, ...shuffledOpponents];

    const grudgeSet = new Set(opts.grudgeHolders ?? []);
    const playerGadget = opts.playerGadgetId ?? defaultKit.gadgetId;
    const shuffleRooms = opts.shuffleRooms ?? false;

    this.initRooms(shuffleRooms);
    this.initManagers(grudgeSet, opts.bonusShutters ?? 0, playerGadget);
    this.initTimelineAndHelicopter();

    // Seed starting leaks (player's home + one other room) plus next-round and
    // two-rounds-out forecasts, scaled for the 9 floodable compartments.
    const workingRooms = this.getWorkingRooms();
    const playerRoom = this.getManagerOwnedRooms(this.playerId)[0] ?? workingRooms[0];
    if (playerRoom) {
      this.setRoomCrisis(playerRoom.id, 'sev1_leak', null);
      if (opts.pipPenalty) {
        this.addRoomWater(playerRoom.id, 1);
      }
    }
    const otherRooms = this.rng.shuffle(workingRooms.filter((r) => r.id !== playerRoom?.id));
    if (otherRooms[0]) this.setRoomCrisis(otherRooms[0].id, 'sev1_leak', null);
    if (otherRooms[1]) otherRooms[1].forecastCrisis = 'sev1_leak';
    if (otherRooms[2]) otherRooms[2].forecastCrisis = 'sev1_leak';
    this.rollDeepForecasts();
    this.rollRoundBounty();

    this.drawPile = this.rng.shuffle(this.playerDeckList);
    this.recomputeGlobalFloodAndTilt();
    this.refreshSprintBudgetsForAll();
    this.drawPlayerHand();
    this.turnOrder = this.computeInitiative();
    this.activeTurnIdx = 0;
    this.rivalTelegraphs = RivalAIController.computeTelegraphs(this);
    // Round 1 uses seat order, so the player always opens the voyage.
    this.runTurnsUntilPlayer();
  }

  public get player(): ManagerState {
    return this.managers[this.playerId];
  }

  /** Top deck number (Recruiter Lounge / Bridge / Helipad). Rooms below it can flood. */
  public get maxDeck(): number {
    return TOP_DECK;
  }

  /** Alias of `sprint`: rounds replaced sprints. */
  public get round(): number {
    return this.sprint;
  }

  /** Manager whose turn it is right now (null during the ship phase / game over). */
  public get activeManagerId(): ManagerId | null {
    if (this.phase !== 'manager_turn') return null;
    return this.turnOrder[this.activeTurnIdx] ?? null;
  }

  public get isPlayerTurn(): boolean {
    return this.outcome === 'ongoing' && this.activeManagerId === this.playerId;
  }

  public get canUndo(): boolean {
    return this.isPlayerTurn && this.undoStack.length > 0;
  }

  /** Reinforced rooms needed (with every room at <= 1 water) for the outright Save-the-Ship win. */
  public get saveShipReinforcedTarget(): number {
    return 7;
  }

  /** Reinforced rooms needed to survive the lone-manager Final Stand. */
  public get finalStandReinforcedTarget(): number {
    return 6;
  }

  /** Reinforced rooms that must be the player's own work for them to be credited with the save. */
  public get playerReinforcedCreditTarget(): number {
    return 4;
  }

  public get playerReinforcedRoomCount(): number {
    return this.getWorkingRooms().filter(
      (r) => r.patchState === 'reinforced' && r.patchedBy === this.playerId && !r.latentDefect,
    ).length;
  }

  public get workingRoomCount(): number {
    return this.getWorkingRooms().length;
  }

  public get totalShipWater(): number {
    return this.getWorkingRooms().reduce((sum, r) => sum + r.water, 0);
  }

  public get maxShipWater(): number {
    return this.getWorkingRooms().length * MAX_ROOM_WATER;
  }

  public get submergedRoomCount(): number {
    return this.getWorkingRooms().filter((r) => r.water >= MAX_ROOM_WATER).length;
  }

  public get sinkSubmergedThreshold(): number {
    return 5;
  }

  /** Total water at which the hull gives out regardless of submerged-room count. */
  public get sinkTotalWaterThreshold(): number {
    return this.maxShipWater - 6;
  }

  public get isShipSinking(): boolean {
    return (
      this.submergedRoomCount >= this.sinkSubmergedThreshold ||
      this.totalShipWater >= this.sinkTotalWaterThreshold
    );
  }

  public get reinforcedRoomCount(): number {
    return this.getWorkingRooms().filter(
      (r) => r.patchState === 'reinforced' && !r.latentDefect,
    ).length;
  }

  public get suspectPatchedRoomCount(): number {
    return this.getWorkingRooms().filter((r) => r.patchState === 'patched').length;
  }

  // ==================== INITIALIZATION (SHUFFLED OR CLASSIC 6-ROOM GRID) ====================

  private initRooms(shuffleRooms: boolean): void {
    // Build all 12 compartments from ShipLayout. Deck 4 never floods; the 9 rooms
    // below it are "working rooms" that take water, leaks and patches.
    for (const def of ROOM_DEFS) {
      const isTop = def.deck >= TOP_DECK;
      this.rooms.push({
        id: def.id,
        name: def.name,
        shortName: def.shortName,
        systemName: def.systemName,
        deck: def.deck,
        col: def.col,
        stationKind: def.stationKind,
        x: roomXForCol(def.col),
        y: roomYForDeck(def.deck),
        width: ROOM_W,
        height: ROOM_H,
        ownerId: null,
        water: !isTop && def.deck === 1 ? 1 : 0,
        crisis: null,
        forecastCrisis: null,
        deepForecast: null,
        patchState: isTop ? undefined : 'none',
        patchedBy: null,
        latentDefect: null,
        shieldReady: false,
        lootCrate: null,
        hasDrainValve: !isTop && def.deck === 1,
        bulkheadClosed: false,
        bulkheadTurnsLeft: 0,
        grateOpenTurns: 0,
        hasBilgePump: def.id === 'bilge',
      });
    }

    // Each manager owns exactly one home room. The other five working rooms are
    // commons: nobody is personally on the hook for them, but they still sink the ship.
    if (shuffleRooms) {
      const working = this.rng.shuffle(this.getWorkingRooms().filter((r) => r.id !== 'cargo'));
      this.activeManagerIds.forEach((id, idx) => {
        if (working[idx]) working[idx].ownerId = id;
      });
    } else {
      const preferredHome: Record<ManagerId, string[]> = {
        brian: ['promenade', 'lounge', 'comms', 'galley'],
        justin: ['lounge', 'server', 'promenade', 'galley'],
        travis: ['infra', 'bilge', 'server', 'platform'],
        michael: ['platform', 'comms', 'galley', 'server'],
      };
      for (const id of this.activeManagerIds) {
        const chosen = preferredHome[id]
          .map((rid) => this.rooms.find((r) => r.id === rid && !r.ownerId))
          .find(Boolean);
        if (chosen) chosen.ownerId = id;
      }
    }
  }

  /** Default standing X for a manager inside a room (spread out so sprites don't stack). */
  public getManagerSlotX(managerId: ManagerId, room: RoomState): number {
    // Offsets chosen to stay clear of every ladder shaft (38, 124 and 210 px into a room).
    const slots = [64, 94, 154, 184];
    const idx = Math.max(0, this.activeManagerIds.indexOf(managerId));
    return room.x + slots[idx % slots.length];
  }

  private clampXIntoRoom(room: RoomState, x: number): number {
    return Math.max(room.x + 24, Math.min(room.x + room.width - 24, x));
  }

  private initManagers(
    grudgeSet: Set<ManagerId>,
    bonusShutters: number,
    playerGadgetId: GadgetId,
  ): void {
    // Deal 3 distinct randomized CPU Personas so every match plays differently!
    const personaPool = this.rng.shuffle(Object.keys(CPU_PERSONA_CATALOG) as CpuPersonaId[]);
    const cpuGearPool: PerkId[] = [
      'servant_leadership',
      'thought_leader_podcast',
      'raci_ninja',
      'zero_inbox_trophy',
    ];
    let cpuIdx = 0;

    for (const id of this.activeManagerIds) {
      const prof = RIVAL_PROFILES[id];
      const homeRoom = this.rooms.find((r) => r.ownerId === id) ?? this.getWorkingRooms()[0];
      const isPlayer = id === this.playerId;
      const hasGrudge = !isPlayer && grudgeSet.has(id);

      let personaId: CpuPersonaId | undefined;
      let agenda: CpuAgendaId | undefined;
      let gadgetId: GadgetId = playerGadgetId;
      let cpuPerkId: PerkId | null = null;

      if (!isPlayer) {
        personaId = hasGrudge ? 'hunter' : personaPool[cpuIdx % personaPool.length];
        agenda =
          // Only the Auditor persona starts out trying to save the ship. (Travis used to
          // always be a loyalist, which made every voyage without him far more dangerous.)
          personaId === 'auditor'
            ? 'turnaround_loyalist'
            : personaId === 'whale'
              ? 'parachute_whale'
              : 'vibe_sprinter';
        cpuIdx++;
        gadgetId = CPU_PERSONA_CATALOG[personaId].preferredGadget;
        if (this.shipConfig.index >= 2) {
          cpuPerkId = this.rng.pick(cpuGearPool);
        }
      }

      // From the Pre-IPO ship onward, one rival is an Elite: +1 MP a turn and a better earn rate.
      const elite = !isPlayer && this.shipConfig.index >= 3 && cpuIdx === 1;

      const gDef = GADGET_CATALOG[gadgetId];
      const badges: PortfolioBadges = {
        hype: id === 'brian',
        impact: id === 'travis',
        network: hasGrudge,
      };

      let startBaseK =
        this.shipConfig.startBaseOfferK +
        (id === 'justin' ? 80 : 0) +
        (hasGrudge ? 110 : 0) +
        (!isPlayer ? DIFFICULTY_CATALOG[this.difficulty].rivalBonusK : 0);

      if (isPlayer) {
        if (this.playerPerks.has('executive_fast_track')) badges.network = true;
        if (this.playerPerks.has('overcaffeinated_seniors')) startBaseK += 160;
      }

      const badgeTiers: PortfolioBadgeTiers = {
        hype: badges.hype ? 1 : 0,
        impact: badges.impact ? 1 : 0,
        network: badges.network ? 1 : 0,
      };

      const cpuExtraCharges =
        this.shipConfig.specialRule === 'dual_crates' || this.difficulty === 'sev0' ? 2 : 1;

      const startX = this.getManagerSlotX(id, homeRoom);
      this.managers[id] = {
        id,
        name: prof.name,
        archetype: elite ? `${prof.archetype} ★ Elite` : prof.archetype,
        elite,
        color: prof.color,
        cssColor: prof.cssColor,
        portraitKey: prof.portraitKey,
        isPlayer,
        deck: homeRoom.deck,
        x: startX,
        roomId: homeRoom.id,
        mp: MP_PER_TURN + (elite ? 1 : 0),
        maxMp: MP_PER_TURN + (elite ? 1 : 0),
        ap: AP_PER_TURN,
        maxAp: AP_PER_TURN,
        badges,
        badgeTiers,
        exposedTurns: 0,
        agenda,
        burnerUsed: false,
        baseOfferK: startBaseK,
        mult: 1,
        gadgetId,
        gadgetCooldown: 0,
        gadgetChargesLeft: isPlayer
          ? gDef.maxCharges > 0
            ? gDef.maxCharges + this.gadgetOverclocks
            : 99
          : cpuExtraCharges,
        embargoActive: false,
        heldLoot: null,
        personaId,
        cpuPerkId,
        loungeFreeUsed: false,
        recruiterCalledThisSprint: false,
        submergedPenaltyCount: 0,
        allHandsCharges: 1 + (isPlayer ? bonusShutters : 0),
        drenchedNextSprint: false,
        seatStaked: false,
        firePoleActive: false,
        skeletonKeyActive: false,
        doubleShotUsed: false,
        declinedChopperCount: 0,
        status: 'active',
        escapedChopperIndex: null,
        compEarnedK: 0,
        compBreakdown: null,
        grudge: hasGrudge,
        intentLabel: isPlayer ? 'Your Turn' : 'Planning',
        bark: hasGrudge ? this.rng.pick(prof.grudgeBarks) : '',
        barkTurns: hasGrudge ? 2 : 0,
        stats: {
          realFixes: 0,
          aiDemos: 0,
          ticketsReassigned: 0,
          demosBurst: 0,
          shuttersPulled: 0,
          whistleblows: 0,
          bails: 0,
          cratesSnatched: 0,
        },
      };
    }
  }

  private initTimelineAndHelicopter(): void {
    this.cliffs = [];
    const zirpBoost = this.mutator.id === 'zirp_hangover' ? 250 : 0;

    this.scheduledChoppers = this.shipConfig.chopperSchedule.map((sc) => ({
      chopperNumber: sc.chopperNumber,
      arrivalSprint: sc.arrivalSprint,
      title: sc.title,
      bonusK: sc.bonusK + zirpBoost,
      departed: false,
      winnerId: null,
    }));

    const first = this.scheduledChoppers[0];
    this.helicopter = {
      phase: 'idle',
      chopperNumber: 1,
      totalChoppers: this.scheduledChoppers.length,
      arrivalSprint: first.arrivalSprint,
      turnsLeft: Math.max(1, first.arrivalSprint - 1),
      bonusCompK: first.bonusK,
      offerTitle: first.title,
    };
  }

  // ==================== SNAPSHOT UNDO / RESET ====================

  private captureSnapshot(): SimSnapshot {
    const clonedManagers = {} as Record<ManagerId, ManagerState>;
    for (const id of this.activeManagerIds) {
      const m = this.managers[id];
      clonedManagers[id] = {
        ...m,
        badges: { ...m.badges },
        badgeTiers: { ...m.badgeTiers },
        compBreakdown: m.compBreakdown ? { ...m.compBreakdown } : null,
        stats: { ...m.stats },
      };
    }
    const clonedTelegraphs: Record<string, RivalTelegraph> = {};
    for (const [k, v] of Object.entries(this.rivalTelegraphs)) {
      clonedTelegraphs[k] = {
        ...v,
        waypoints: v.waypoints.map((w) => ({ ...w })),
      };
    }
    return {
      sprint: this.sprint,
      phase: this.phase,
      turnOrder: [...this.turnOrder],
      activeTurnIdx: this.activeTurnIdx,
      stationClaims: { ...this.stationClaims },
      initiativeClaims: [...this.initiativeClaims],
      captainsLogSeenBy: [...this.captainsLogSeenBy],
      finalStandTurnsLeft: this.finalStandTurnsLeft,
      outcome: this.outcome,
      sunkScapegoatId: this.sunkScapegoatId,
      saviorWinnerId: this.saviorWinnerId,
      outbidByRivalId: this.outbidByRivalId,
      escapedOrder: [...this.escapedOrder],
      rooms: this.rooms.map((r) => ({
        ...r,
        crisis: r.crisis ? { ...r.crisis } : null,
        latentDefect: r.latentDefect ? { ...r.latentDefect } : null,
      })),
      managers: clonedManagers,
      playerHand: this.playerHand.map((c) => ({ ...c })),
      drawPile: [...this.drawPile],
      discardPile: [...this.discardPile],
      shutters: this.shutters.map((s) => ({ ...s })),
      cliffs: [],
      scheduledChoppers: this.scheduledChoppers.map((sc) => ({ ...sc })),
      helicopter: { ...this.helicopter },
      activeEvent: this.activeEvent ? { ...this.activeEvent } : null,
      feed: this.feed.map((f) => ({ ...f })),
      rivalTelegraphs: clonedTelegraphs,
      globalFlood: this.globalFlood,
      shipTiltDeg: this.shipTiltDeg,
      nextEntityId: this.nextEntityId,
      rngState: this.rng.s,
    };
  }

  private applySnapshot(snap: SimSnapshot): void {
    this.sprint = snap.sprint;
    this.phase = snap.phase;
    this.turnOrder = [...snap.turnOrder];
    this.activeTurnIdx = snap.activeTurnIdx;
    this.stationClaims = { ...snap.stationClaims };
    this.initiativeClaims = [...snap.initiativeClaims];
    this.captainsLogSeenBy = [...snap.captainsLogSeenBy];
    this.finalStandTurnsLeft = snap.finalStandTurnsLeft;
    this.outcome = snap.outcome;
    this.sunkScapegoatId = snap.sunkScapegoatId;
    this.saviorWinnerId = snap.saviorWinnerId;
    this.outbidByRivalId = snap.outbidByRivalId;
    this.escapedOrder = [...snap.escapedOrder];
    this.rooms = snap.rooms.map((r) => ({
      ...r,
      crisis: r.crisis ? { ...r.crisis } : null,
      latentDefect: r.latentDefect ? { ...r.latentDefect } : null,
    }));
    const restoredManagers = {} as Record<ManagerId, ManagerState>;
    for (const id of this.activeManagerIds) {
      const m = snap.managers[id];
      restoredManagers[id] = {
        ...m,
        badges: { ...m.badges },
        badgeTiers: { ...m.badgeTiers },
        compBreakdown: m.compBreakdown ? { ...m.compBreakdown } : null,
        stats: { ...m.stats },
      };
    }
    this.managers = restoredManagers;
    this.playerHand = snap.playerHand.map((c) => ({ ...c }));
    this.drawPile = [...snap.drawPile];
    this.discardPile = [...snap.discardPile];
    this.shutters = snap.shutters.map((s) => ({ ...s }));
    this.cliffs = [];
    this.scheduledChoppers = snap.scheduledChoppers.map((sc) => ({ ...sc }));
    this.helicopter = { ...snap.helicopter };
    this.activeEvent = snap.activeEvent ? { ...snap.activeEvent } : null;
    this.feed = snap.feed.map((f) => ({ ...f }));
    const restoredTele: Record<string, RivalTelegraph> = {};
    for (const [k, v] of Object.entries(snap.rivalTelegraphs)) {
      restoredTele[k] = { ...v, waypoints: v.waypoints.map((w) => ({ ...w })) };
    }
    this.rivalTelegraphs = restoredTele;
    this.globalFlood = snap.globalFlood;
    this.shipTiltDeg = snap.shipTiltDeg;
    this.nextEntityId = snap.nextEntityId;
    this.rng.s = snap.rngState;
  }

  public lockSprintUndoBaseline(): void {
    this.sprintStartSnapshot = this.captureSnapshot();
    this.undoStack = [];
  }

  /** Snapshot before an undoable step (walking, Hustle, Double Shot, movement cards). */
  private recordUndoPoint(managerId: ManagerId): void {
    if (managerId === this.playerId && this.isPlayerTurn) {
      this.undoStack.push(this.captureSnapshot());
    }
  }

  /**
   * Called when the player takes an action or reveals hidden information (crate,
   * forecast). Moves made before it can no longer be undone.
   */
  private commitPlayerAction(managerId: ManagerId): void {
    if (managerId !== this.playerId) return;
    this.undoStack = [];
  }

  public undoLastStep(): boolean {
    if (!this.canUndo) return false;
    const prev = this.undoStack.pop()!;
    this.applySnapshot(prev);
    return true;
  }

  /** Rewind every still-undoable move of the current turn. */
  public resetCurrentSprint(): boolean {
    if (!this.isPlayerTurn || this.undoStack.length === 0) return false;
    this.applySnapshot(this.undoStack[0]);
    this.undoStack = [];
    return true;
  }

  // ==================== QUERIES & PURE FLAT $TC MATH ====================

  public getRoom(roomId: string): RoomState | undefined {
    return this.rooms.find((r) => r.id === roomId);
  }

  public getWorkingRooms(): RoomState[] {
    return this.rooms.filter((r) => r.deck < this.maxDeck);
  }

  public getRoomAt(deck: number, x: number): RoomState | undefined {
    const onDeck = this.rooms.filter((r) => r.deck === deck);
    return (
      onDeck.find((r) => x >= r.x - 4 && x <= r.x + r.width + 4) ??
      onDeck.sort(
        (a, b) => Math.abs(a.x + a.width / 2 - x) - Math.abs(b.x + b.width / 2 - x),
      )[0]
    );
  }

  /** Room directly underneath (same column), regardless of whether a ladder connects them. */
  public getRoomBelow(room: RoomState): RoomState | undefined {
    return this.rooms.find((r) => r.deck === room.deck - 1 && r.col === room.col);
  }

  /** Side-by-side working rooms on the same deck. */
  public getAdjacentDeckRooms(room: RoomState): RoomState[] {
    return this.getWorkingRooms().filter(
      (r) => r.deck === room.deck && Math.abs(r.col - room.col) === 1,
    );
  }

  /**
   * Where the next unit of water goes when `room` is already full: down the ladder
   * hatch if this room has one, otherwise sideways into the driest neighbour.
   */
  public getOverflowTarget(room: RoomState, waterOf?: (r: RoomState) => number): RoomState | undefined {
    const w = waterOf ?? ((r: RoomState) => r.water);
    if (room.deck > 1 && ladderExists(room.col, room.deck - 1)) {
      const below = this.getRoomBelow(room);
      if (below && below.deck < this.maxDeck && w(below) < MAX_ROOM_WATER) return below;
    }
    return this.getAdjacentDeckRooms(room)
      .filter((r) => w(r) < MAX_ROOM_WATER)
      .sort((a, b) => w(a) - w(b) || a.col - b.col)[0];
  }

  public getManagerOwnedRooms(id: ManagerId): RoomState[] {
    return this.rooms.filter((r) => r.ownerId === id);
  }

  public getManagerMaxWater(id: ManagerId): number {
    return this.getManagerOwnedRooms(id).reduce((mx, r) => Math.max(mx, r.water), 0);
  }

  public getBadgeCount(id: ManagerId): number {
    const b = this.managers[id]?.badges;
    if (!b) return 0;
    return (b.hype ? 1 : 0) + (b.impact ? 1 : 0) + (b.network ? 1 : 0);
  }

  public getGoldBadgeCount(id: ManagerId): number {
    const bt = this.managers[id]?.badgeTiers;
    if (!bt) return 0;
    return (bt.hype >= 2 ? 1 : 0) + (bt.impact >= 2 ? 1 : 0) + (bt.network >= 2 ? 1 : 0);
  }

  public hasAllBadges(id: ManagerId): boolean {
    return this.getBadgeCount(id) >= 3;
  }

  public hasChopperCredentials(id: ManagerId, chopperNum = this.helicopter.chopperNumber): boolean {
    if (!this.hasAllBadges(id)) return false;
    if (chopperNum >= 2 && this.getGoldBadgeCount(id) < 2) return false;
    return true;
  }

  public isManagerSubmergedLocked(id: ManagerId): boolean {
    if (id === this.playerId && this.playerPerks.has('crisis_pr_retainer')) {
      return false;
    }
    return this.getManagerOwnedRooms(id).some((r) => r.water >= MAX_ROOM_WATER);
  }

  public canManagerBoardChopper(m: ManagerState, chopperNum = this.helicopter.chopperNumber): boolean {
    if (m.status !== 'active') return false;
    if (!this.hasChopperCredentials(m.id, chopperNum)) return false;
    if (this.isManagerSubmergedLocked(m.id)) return false;
    if (
      m.id === this.playerId &&
      this.playerPerks.has('golden_handcuffs') &&
      this.helicopter.totalChoppers > 1 &&
      chopperNum === 1
    ) {
      return false;
    }
    return true;
  }

  /** Managers standing on the Helipad with a staked seat and valid credentials. */
  public getHelipadContenders(): ManagerState[] {
    return this.activeManagerIds
      .map((id) => this.managers[id])
      .filter(
        (m) =>
          m.roomId === 'helipad' &&
          m.seatStaked &&
          this.canManagerBoardChopper(m, this.helicopter.chopperNumber),
      );
  }

  public getLeadingHelipadBidder(): ManagerId | null {
    const h = this.helicopter;
    if (h.phase !== 'hovering') return null;
    const contenders = this.getHelipadContenders();
    if (contenders.length === 0) return null;
    contenders.sort((a, b) => {
      const ca = this.calculateLiveCompBreakdown(a.id, h.chopperNumber).totalCompK;
      const cb = this.calculateLiveCompBreakdown(b.id, h.chopperNumber).totalCompK;
      if (cb !== ca) return cb - ca;
      return a.isPlayer ? -1 : 1;
    });
    return contenders[0].id;
  }

  public getOfferForChopper(chopperNum: number): { title: string; bonusK: number } {
    const found =
      this.scheduledChoppers.find((c) => c.chopperNumber === chopperNum) ??
      this.scheduledChoppers[this.scheduledChoppers.length - 1];
    return { title: found.title, bonusK: found.bonusK };
  }

  public calculateLiveCompBreakdown(id: ManagerId, overrideChopperNum?: number): CompBreakdown {
    const m = this.managers[id] ?? this.player;
    const baseOfferK = Math.round(m.baseOfferK * m.mult);

    let chopperBonusK = 0;
    if (overrideChopperNum !== undefined) {
      const offer = this.getOfferForChopper(overrideChopperNum);
      chopperBonusK =
        offer.bonusK +
        (id === this.playerId && this.playerPerks.has('golden_handcuffs') && overrideChopperNum >= 2
          ? 650
          : 0);
    }

    const totalCompK = baseOfferK + chopperBonusK;
    const signingCashK = Math.round(totalCompK * 0.28);

    return {
      baseOfferK,
      chopperBonusK,
      effectiveBaseK: totalCompK,
      mult: 1,
      lastChopperMult: 1,
      perkMult: 1,
      finalMult: 1,
      totalCompK,
      signingCashK,
    };
  }

  public getTopLeaderId(): ManagerId {
    let bestId = this.playerId;
    let bestVal = -1;
    for (const id of this.activeManagerIds) {
      if (this.managers[id].status !== 'active') continue;
      const c = this.calculateLiveCompBreakdown(id).totalCompK;
      if (c > bestVal) {
        bestVal = c;
        bestId = id;
      }
    }
    return bestId;
  }

  public getSimplePriorityHint(): { tone: 'goal' | 'danger' | 'extract'; text: string } {
    const p = this.player;
    const h = this.helicopter;
    const maxWater = this.getManagerMaxWater(this.playerId);

    if (this.finalStandTurnsLeft > 0) {
      return {
        tone: 'extract',
        text: `⚓ FINAL STAND (${this.finalStandTurnsLeft} rounds left): Hold ${this.finalStandReinforcedTarget}+ 🛡️ Reinforced Rooms (${this.reinforcedRoomCount}/${this.workingRoomCount}) & 0 Flooded to SAVE THE SHIP!`,
      };
    }

    if (this.isManagerSubmergedLocked(this.playerId)) {
      return {
        tone: 'danger',
        text: '🌊 Your room is 4/4 flooded! Fix it right (🛡️) or bail water to unlock boarding.',
      };
    }
    if (maxWater >= 3) {
      return {
        tone: 'danger',
        text: '⚠️ Your room is 3/4 full (System Offline)! Drain it before it hits 4/4.',
      };
    }
    if (this.reinforcedRoomCount >= this.saveShipReinforcedTarget - 2) {
      return {
        tone: 'extract',
        text: `🛡️ Hull ${this.reinforcedRoomCount}/${this.workingRoomCount} Reinforced! Reach ${this.saveShipReinforcedTarget} calm reinforced rooms (Round 6+) to SAVE THE SHIP & wipe out quitters!`,
      };
    }
    if (this.canManagerBoardChopper(p) && h.phase === 'hovering') {
      const padLeader = this.getLeadingHelipadBidder();
      if (p.roomId === 'helipad' && !p.seatStaked) {
        return {
          tone: 'extract',
          text: '🚁 You are on the Helipad but have no seat! Use the Stake Seat station (1⚡) to bid.',
        };
      }
      if (p.roomId === 'helipad') {
        if (padLeader && padLeader !== this.playerId) {
          return {
            tone: 'danger',
            text: `⚠️ ${RIVAL_PROFILES[padLeader].name} out-bids you on the Helipad! Boost $TC or Bump them off!`,
          };
        }
        return {
          tone: 'extract',
          text:
            h.turnsLeft > 1
              ? '🚁 Holding Helipad Lead (Touchdown)! Defend your lead until Final Liftoff next round!'
              : '🚁 FINAL LIFTOFF! Click End Turn to extract and claim the seat!',
        };
      }
      const padMp = this.findShortestPath(this.playerId, 'helipad').mpCost;
      return {
        tone: 'extract',
        text:
          h.turnsLeft > 1
            ? `🚁 Chopper Touchdown! The Helipad is ${padMp} 🥾 away: take the east ladder & Stake a Seat before Final Liftoff!`
            : `🚁 FINAL LIFTOFF ROUND! Reach the Helipad (${padMp} 🥾) and Stake a Seat now!`,
      };
    }

    const crateRoom = this.getWorkingRooms().find((r) => r.lootCrate);
    if (crateRoom && !p.heldLoot) {
      return {
        tone: 'goal',
        text: `🎁 Supply Crate in the ${crateRoom.shortName}: first manager to walk in takes it!`,
      };
    }

    const missing: string[] = [];
    if (!p.badges.hype) missing.push('✨ Hype');
    if (!p.badges.impact) missing.push('🛠 Impact');
    if (!p.badges.network) missing.push('☕ Network');

    if (missing.length > 0) {
      return {
        tone: 'goal',
        text: `Collect ${missing.join(' + ')} to unlock Chopper #1 (walk to a station or play a card on site).`,
      };
    }

    if (h.chopperNumber >= 2 && this.getGoldBadgeCount(this.playerId) < 2) {
      const needGold = 2 - this.getGoldBadgeCount(this.playerId);
      return {
        tone: 'goal',
        text: `★★ Executive Chopper #${h.chopperNumber} requires ${needGold} more Gold ★★ Seal${needGold > 1 ? 's' : ''} (+$120K each)!`,
      };
    }

    const turnsLeft = Math.max(0, h.arrivalSprint - this.sprint);
    return {
      tone: 'extract',
      text: `✅ Credentials ready! Stack $TC near the east ladder: Chopper #${h.chopperNumber} lands ${turnsLeft <= 1 ? 'NEXT ROUND' : `in ${turnsLeft} Rounds`}.`,
    };
  }

  public getObjectiveHint(): {
    tone: 'goal' | 'danger' | 'extract';
    headline: string;
    detail: string;
  } {
    const simple = this.getSimplePriorityHint();
    return { tone: simple.tone, headline: simple.text, detail: '' };
  }

  public calculateProjectedEndOfSprintWater(): Record<string, number> {
    const simWater: Record<string, number> = {};
    for (const r of this.rooms) simWater[r.id] = r.water;
    if (this.pauseLeaksNextTurn) return simWater;

    const working = this.getWorkingRooms();
    for (const room of working) {
      let inflow = 0;
      if (room.crisis && (room.crisis.kind === 'sev1_leak' || room.crisis.kind === 'p0_ticket')) {
        inflow += 1;
      }
      if (room.crisis && room.crisis.kind === 'ai_demo_bomb' && room.crisis.turnsLeft <= 1) {
        inflow += 2;
      }
      if (room.latentDefect && room.latentDefect.turnsLeft <= 1) {
        // Only the author can foresee their own shortcut rupturing.
        if (room.latentDefect.authorId === this.playerId) inflow += 2;
      }
      for (let k = 0; k < inflow; k++) {
        if (simWater[room.id] < MAX_ROOM_WATER) {
          simWater[room.id] += 1;
        } else {
          const spill = this.getOverflowTarget(room, (r) => simWater[r.id]);
          if (spill) simWater[spill.id] += 1;
        }
      }
    }

    return simWater;
  }

  // ==================== ACTIVE DESK GADGETS ([Q] — 0 ACTIONS!) & LOOT ([E]) ====================

  public canUsePlayerGadget(): boolean {
    if (!this.isPlayerTurn) return false;
    const p = this.player;
    if (!p || p.status !== 'active') return false;
    if (p.gadgetCooldown > 0 || p.gadgetChargesLeft <= 0) return false;

    const g = p.gadgetId;
    if (g === 'viral_embargo' && p.embargoActive) return false;
    if (g === 'vip_pass' && p.roomId === 'helipad') return false;
    if (g === 'poach_hook') {
      return this.activeManagerIds.some((id) => id !== this.playerId && this.managers[id].status === 'active');
    }
    return true;
  }

  public usePlayerGadget(): SimAnimEvent[] {
    if (!this.canUsePlayerGadget()) return [];
    const p = this.player;
    const pid = this.playerId;
    const gDef = GADGET_CATALOG[p.gadgetId];
    this.commitPlayerAction(pid);

    if (gDef.cooldownTurns > 0) {
      p.gadgetCooldown = Math.max(1, gDef.cooldownTurns - this.gadgetOverclocks);
    } else {
      p.gadgetChargesLeft = Math.max(0, p.gadgetChargesLeft - 1);
    }

    const events: SimAnimEvent[] = [];

    if (p.gadgetId === 'bilge_vacuum') {
      const myRoom = this.getManagerOwnedRooms(pid)[0];
      const target =
        myRoom && (myRoom.water > 0 || myRoom.crisis)
          ? myRoom
          : [...this.getWorkingRooms()].sort((a, b) => b.water - a.water)[0];
      if (target) {
        if (target.crisis?.kind === 'sev1_leak') target.crisis = null;
        this.addRoomWater(target.id, -2);
        events.push({
          type: 'action_fx',
          actorId: pid,
          deck: target.deck,
          x: target.x + target.width * 0.5,
          fxKind: 'fix',
          popText: `🧯 VACUUM -2🌊!`,
          popColor: '#34d399',
        });
      }
    } else if (p.gadgetId === 'viral_embargo') {
      p.embargoActive = true;
      events.push({
        type: 'action_fx',
        actorId: pid,
        deck: p.deck,
        x: p.x,
        fxKind: 'grift',
        popText: `📣 NEXT CARD +$150K!`,
        popColor: '#fde047',
      });
    } else if (p.gadgetId === 'poach_hook') {
      const victim = this.pickTopRivalVictim(pid);
      if (victim) {
        this.addBaseOffer(victim, -130);
        const gained = this.addBaseOffer(pid, 130);
        events.push({
          type: 'action_fx',
          actorId: pid,
          deck: p.deck,
          x: p.x,
          fxKind: 'sabotage',
          popText: `🪝 POACHED +$${gained}K!`,
          popColor: '#fde047',
          rewardChip: { kind: 'cash', label: `+$${gained}K` },
        });
      }
    } else if (p.gadgetId === 'mag_clamp') {
      const myCol: ShipCol = this.getRoom(p.roomId)?.col ?? 0;
      const existingIdx = this.shutters.findIndex((s) => s.col === myCol);
      if (existingIdx >= 0) {
        const opened = this.shutters.splice(existingIdx, 1)[0];
        events.push({
          type: 'action_fx',
          actorId: pid,
          deck: opened.betweenDeckLow + 1,
          x: STAIR_COLS[myCol],
          fxKind: 'fix',
          popText: `🚧 LADDER UNLOCKED!`,
          popColor: '#34d399',
        });
      } else {
        // Clamp the ladder directly above the richest rival (or the nearest real ladder segment).
        const victim = this.pickTopRivalVictim(pid);
        const vRoom = victim ? this.getRoom(this.managers[victim].roomId) : undefined;
        const preferredCol: ShipCol = vRoom?.col ?? 2;
        const vCol: ShipCol = clampLadderLowDeck(preferredCol, vRoom?.deck ?? 2) !== null ? preferredCol : 0;
        const vDeck = clampLadderLowDeck(vCol, Math.min(this.maxDeck - 1, vRoom?.deck ?? 2)) ?? 2;
        if (!this.isLadderLocked(vCol, vDeck)) {
          this.shutters.push({ col: vCol, betweenDeckLow: vDeck, turnsLeft: 2, pulledBy: pid });
        }
        const gained = this.addBaseOffer(pid, 75);
        events.push({
          type: 'action_fx',
          actorId: pid,
          deck: vDeck + 1,
          x: STAIR_COLS[vCol],
          fxKind: 'shutter',
          popText: `🚧 CLAMPED +$${gained}K!`,
          popColor: '#f87171',
          rewardChip: { kind: 'cash', label: `+$${gained}K` },
        });
      }
    } else if (p.gadgetId === 'nitro_brew') {
      p.ap += 1;
      events.push({
        type: 'action_fx',
        actorId: pid,
        deck: p.deck,
        x: p.x,
        fxKind: 'vest',
        popText: `☕ +1 EXTRA ACTION!`,
        popColor: '#38bdf8',
      });
    } else if (p.gadgetId === 'remote_detonator') {
      const bombRoom =
        this.getWorkingRooms().find(
          (r) => r.crisis?.kind === 'ai_demo_bomb' && r.ownerId !== pid,
        ) ?? this.getWorkingRooms().find((r) => r.crisis?.kind === 'ai_demo_bomb');

      if (bombRoom) {
        this.setRoomCrisis(bombRoom.id, 'sev1_leak', null);
        this.addRoomWater(bombRoom.id, 2);
        const bonus = 165 + (this.playerPerks.has('thought_leader_podcast') ? 110 : 0);
        const gained = this.addBaseOffer(pid, bonus);
        events.push({
          type: 'explosion',
          roomId: bombRoom.id,
          deck: bombRoom.deck,
          x: bombRoom.x + bombRoom.width * 0.68,
          label: `💥 DETONATED (+2🌊)!`,
        });
        events.push({
          type: 'action_fx',
          actorId: pid,
          deck: p.deck,
          x: p.x,
          fxKind: 'grift',
          popText: `💣 +$${gained}K!`,
          popColor: '#fde047',
          rewardChip: { kind: 'cash', label: `+$${gained}K` },
        });
      } else {
        const victim = this.pickTopRivalVictim(pid);
        const vRoom = victim ? this.getManagerOwnedRooms(victim)[0] : this.getWorkingRooms()[0];
        if (vRoom) {
          this.setRoomCrisis(vRoom.id, 'ai_demo_bomb', pid, 1);
          const gained = this.addBaseOffer(pid, 125);
          events.push({
            type: 'action_fx',
            actorId: pid,
            deck: vRoom.deck,
            x: vRoom.x + vRoom.width * 0.5,
            fxKind: 'sabotage',
            popText: `💣 ARMED 1T BOMB +$${gained}K!`,
            popColor: '#fde047',
            rewardChip: { kind: 'cash', label: `+$${gained}K` },
          });
        }
      }
    } else if (p.gadgetId === 'vip_pass') {
      events.push(...this.teleportManager(pid, 'helipad'));
      events.push({
        type: 'action_fx',
        actorId: pid,
        deck: this.maxDeck,
        x: p.x,
        fxKind: 'vest',
        popText: `🚁 VIP HELIPAD HOP!`,
        popColor: '#4ade80',
      });
    }

    return events;
  }

  public canUsePlayerLoot(): boolean {
    if (!this.isPlayerTurn) return false;
    return Boolean(this.player?.status === 'active' && this.player.heldLoot);
  }

  public usePlayerLoot(): SimAnimEvent[] {
    if (!this.canUsePlayerLoot()) return [];
    const p = this.player;
    const pid = this.playerId;
    const item = p.heldLoot!;
    this.commitPlayerAction(pid);
    p.heldLoot = null;

    const events: SimAnimEvent[] = [];
    if (item === 'patch_kit') {
      const myRoom = this.getManagerOwnedRooms(pid)[0] ?? this.getWorkingRooms()[0];
      myRoom.crisis = null;
      this.addRoomWater(myRoom.id, -2);
      events.push({
        type: 'action_fx',
        actorId: pid,
        deck: myRoom.deck,
        x: myRoom.x + myRoom.width * 0.5,
        fxKind: 'fix',
        popText: `🧰 FLEX-TAPE -2🌊!`,
        popColor: '#34d399',
      });
    } else if (item === 'offer_wire') {
      const gained = this.addBaseOffer(pid, 220);
      events.push({
        type: 'action_fx',
        actorId: pid,
        deck: p.deck,
        x: p.x,
        fxKind: 'vest',
        popText: `💼 WIRE +$${gained}K!`,
        popColor: '#fde047',
        rewardChip: { kind: 'cash', label: `+$${gained}K` },
      });
    } else if (item === 'reorg_memo') {
      const padRival = this.activeManagerIds.find(
        (id) => id !== pid && this.managers[id].status === 'active' && this.managers[id].roomId === 'helipad',
      );
      const victim = padRival ?? this.pickTopRivalVictim(pid);
      if (victim) {
        events.push(...this.teleportManager(victim, this.getBumpDestinationRoom().id));
        this.addBaseOffer(victim, -60);
      }
      const gained = this.addBaseOffer(pid, 130);
      events.push({
        type: 'action_fx',
        actorId: pid,
        deck: p.deck,
        x: p.x,
        fxKind: 'sabotage',
        popText: `🍌 BUMPED RIVAL +$${gained}K!`,
        popColor: '#e879f9',
        rewardChip: { kind: 'cash', label: `+$${gained}K` },
      });
    }
    return events;
  }

  private collectRoomCrateIfPresent(actorId: ManagerId, room: RoomState): string {
    if (!room.lootCrate) return '';
    const item = room.lootCrate;
    room.lootCrate = null;
    const m = this.managers[actorId];
    if (!m) return '';
    m.stats.cratesSnatched = (m.stats.cratesSnatched ?? 0) + 1;

    if (m.isPlayer) {
      if (!m.heldLoot) {
        m.heldLoot = item;
        return ` & 🎁 ${LOOT_ITEM_CATALOG[item].name}!`;
      }
      this.addBaseOffer(actorId, 140);
      return ` & 🎁 +$140K!`;
    } else {
      // CPU immediately cashes/triggers the crate!
      if (item === 'patch_kit') {
        const r = this.getManagerOwnedRooms(actorId)[0] ?? room;
        this.addRoomWater(r.id, -2);
      } else {
        this.addBaseOffer(actorId, 160);
      }
      return ` (🎁 Snatched!)`;
    }
  }

  // ==================== MOVE POINT PATHFINDING (WEIGHTED ROOM GRAPH) ====================

  /** Is the ladder segment in `col` between `lowDeck` and `lowDeck + 1` shuttered? */
  public isLadderLocked(col: number, lowDeck: number): boolean {
    return this.shutters.some((s) => s.col === col && s.betweenDeckLow === lowDeck);
  }

  /** Extra MP to wade into a room at its current water level. */
  public getWadeCost(room: RoomState): number {
    if (room.deck >= this.maxDeck) return 0;
    return WADE_MP_BY_WATER[Math.max(0, Math.min(MAX_ROOM_WATER, room.water))];
  }

  /**
   * Dijkstra over the door/ladder graph from `startRoomId`.
   * Door 1 MP, ladder up 2, ladder down 1 (0 with Fire Pole), +1/+2 to wade into
   * water 2/3. A submerged room (water 4) can be entered as a destination (+3) but
   * never walked through. Pulled shutters and closed bulkheads are impassable.
   */
  private computeMoveGraph(
    startRoomId: string,
    opts: { ignoreLocks: boolean; freeSlides: boolean },
  ): {
    dist: Record<string, number>;
    prev: Record<string, { roomId: string; travel: 'door' | 'ladder_up' | 'ladder_down'; x: number; cost: number; wade: number } | null>;
  } {
    const dist: Record<string, number> = {};
    const prev: Record<
      string,
      { roomId: string; travel: 'door' | 'ladder_up' | 'ladder_down'; x: number; cost: number; wade: number } | null
    > = {};
    const visited = new Set<string>();
    const byId: Record<string, RoomState> = {};
    for (const r of this.rooms) {
      dist[r.id] = Infinity;
      prev[r.id] = null;
      byId[r.id] = r;
    }
    if (!byId[startRoomId]) return { dist, prev };
    dist[startRoomId] = 0;

    while (true) {
      let u: RoomState | undefined;
      let best = Infinity;
      for (const r of this.rooms) {
        if (!visited.has(r.id) && dist[r.id] < best) {
          best = dist[r.id];
          u = r;
        }
      }
      if (!u) break;
      visited.add(u.id);

      // You can wade INTO a submerged room, but not onward through it.
      const uSubmerged = u.deck < this.maxDeck && u.water >= MAX_ROOM_WATER;
      if (uSubmerged && u.id !== startRoomId) continue;

      for (const nb of getRoomNeighbors(u.id)) {
        const v = byId[nb.roomId];
        if (!v || visited.has(v.id)) continue;
        if (!opts.ignoreLocks) {
          if (nb.edge.kind === 'ladder' && this.isLadderLocked(nb.edge.col!, nb.edge.lowDeck!)) continue;
          if (nb.edge.kind === 'door' && (u.bulkheadClosed || v.bulkheadClosed)) continue;
        }
        const base =
          nb.travel === 'door'
            ? MP_COST_DOOR
            : nb.travel === 'ladder_up'
              ? MP_COST_LADDER_UP
              : opts.freeSlides
                ? 0
                : MP_COST_LADDER_DOWN;
        const wade = this.getWadeCost(v);
        const alt = dist[u.id] + base + wade;
        if (alt < dist[v.id]) {
          dist[v.id] = alt;
          prev[v.id] = { roomId: u.id, travel: nb.travel, x: nb.edge.x, cost: base + wade, wade };
        }
      }
    }
    return { dist, prev };
  }

  private resolvePathOptions(managerId: ManagerId, opts?: PathOptions) {
    const m = this.managers[managerId];
    return {
      ignoreLocks: opts?.ignoreLocks ?? Boolean(m?.skeletonKeyActive),
      freeSlides: opts?.freeSlides ?? Boolean(m?.firePoleActive),
    };
  }

  public findShortestPath(
    managerId: ManagerId,
    targetRoomId: string,
    targetX?: number,
    opts?: PathOptions,
  ): PathResult {
    const m = this.managers[managerId];
    const startRoom = this.getRoom(opts?.fromRoomId ?? m?.roomId ?? '');
    const targetRoom = this.getRoom(targetRoomId);
    if (!m || !startRoom || !targetRoom) return NO_PATH;

    const finalX =
      targetX !== undefined
        ? this.clampXIntoRoom(targetRoom, targetX)
        : this.getManagerSlotX(managerId, targetRoom);

    if (startRoom.id === targetRoom.id) {
      const shuffle = !opts?.fromRoomId && Math.abs(m.x - finalX) > 6;
      const wps: ShipWaypoint[] = shuffle ? [{ deck: targetRoom.deck, x: finalX, roomId: targetRoom.id }] : [];
      return {
        reachable: true,
        blocked: false,
        mpCost: 0,
        totalStepCost: 0,
        segments: shuffle
          ? [
              {
                fromRoomId: targetRoom.id,
                toRoomId: targetRoom.id,
                travel: 'walk',
                edgeKind: null,
                mpCost: 0,
                wadeCost: 0,
                waypoints: [{ deck: targetRoom.deck, x: finalX }],
              },
            ]
          : [],
        waypoints: wps,
      };
    }

    const { dist, prev } = this.computeMoveGraph(startRoom.id, this.resolvePathOptions(managerId, opts));
    if (!Number.isFinite(dist[targetRoom.id])) return NO_PATH;

    const chain: Array<{ from: RoomState; to: RoomState; travel: 'door' | 'ladder_up' | 'ladder_down'; x: number; cost: number; wade: number }> = [];
    let curId = targetRoom.id;
    while (curId !== startRoom.id) {
      const step = prev[curId];
      if (!step) return NO_PATH;
      chain.unshift({
        from: this.getRoom(step.roomId)!,
        to: this.getRoom(curId)!,
        travel: step.travel,
        x: step.x,
        cost: step.cost,
        wade: step.wade,
      });
      curId = step.roomId;
    }

    const segments: PathSegment[] = [];
    const waypoints: ShipWaypoint[] = [];
    chain.forEach((leg, i) => {
      const isLast = i === chain.length - 1;
      const pts: Array<{ deck: number; x: number }> = [];
      if (leg.travel === 'door') {
        // Walk to the doorway, then a few px past it so the sprite ends inside the next room.
        const inward = leg.to.col > leg.from.col ? 14 : -14;
        pts.push({ deck: leg.to.deck, x: leg.x + inward });
      } else {
        pts.push({ deck: leg.from.deck, x: leg.x });
        pts.push({ deck: leg.to.deck, x: leg.x });
      }
      if (isLast && Math.abs(pts[pts.length - 1].x - finalX) > 6) {
        pts.push({ deck: leg.to.deck, x: finalX });
      }
      segments.push({
        fromRoomId: leg.from.id,
        toRoomId: leg.to.id,
        travel: leg.travel,
        edgeKind: leg.travel === 'door' ? 'door' : 'ladder',
        mpCost: leg.cost,
        wadeCost: leg.wade,
        waypoints: pts,
      });
      for (const p of pts) waypoints.push({ deck: p.deck, x: p.x, roomId: leg.to.id });
    });

    const mpCost = dist[targetRoom.id];
    return { reachable: true, blocked: false, mpCost, totalStepCost: mpCost, segments, waypoints };
  }

  /** MP cost from the manager's room to every room (Infinity when cut off). */
  public getMoveCostMap(managerId: ManagerId, opts?: PathOptions): Record<string, number> {
    const m = this.managers[managerId];
    const start = opts?.fromRoomId ?? m?.roomId;
    if (!m || !start) return {};
    return this.computeMoveGraph(start, this.resolvePathOptions(managerId, opts)).dist;
  }

  /**
   * Rooms the manager can walk to. `mpBudget` defaults to their remaining MP; rooms
   * beyond it that Hustle (1 AP -> +2 MP) could still cover are flagged `needsHustle`.
   */
  public getReachableRooms(managerId: ManagerId, mpBudget?: number): ReachableRoom[] {
    const m = this.managers[managerId];
    if (!m || m.status !== 'active') return [];
    const budget = mpBudget ?? m.mp;
    const hustleBudget = budget + m.ap * HUSTLE_MP;
    const dist = this.getMoveCostMap(managerId);
    const out: ReachableRoom[] = [];
    for (const room of this.rooms) {
      const cost = dist[room.id];
      if (room.id === m.roomId || !Number.isFinite(cost) || cost > hustleBudget) continue;
      const hustlesNeeded = cost <= budget ? 0 : Math.ceil((cost - budget) / HUSTLE_MP);
      out.push({
        roomId: room.id,
        mpCost: cost,
        inBudget: cost <= budget,
        needsHustle: cost > budget,
        hustlesNeeded,
      });
    }
    return out.sort((a, b) => a.mpCost - b.mpCost);
  }

  /** Rooms within card REACH 1 of `roomId`: itself plus every room joined by an open door or ladder. */
  public getRoomsWithinReach1(roomId: string): string[] {
    const out = [roomId];
    for (const nb of getRoomNeighbors(roomId)) {
      if (nb.edge.kind === 'ladder' && this.isLadderLocked(nb.edge.col!, nb.edge.lowDeck!)) continue;
      out.push(nb.roomId);
    }
    return out;
  }

  /**
   * Where a manager must stand to use something with the given range on `targetRoomId`,
   * and what it costs in MP to get there.
   */
  public getApproach(
    managerId: ManagerId,
    targetRoomId: string,
    range: CardRange,
  ): { inRange: boolean; approachRoomId: string; mpCost: number } {
    const m = this.managers[managerId];
    if (range === 'remote') return { inRange: true, approachRoomId: m.roomId, mpCost: 0 };
    const standRooms = range === 'onsite' ? [targetRoomId] : this.getRoomsWithinReach1(targetRoomId);
    if (standRooms.includes(m.roomId)) return { inRange: true, approachRoomId: m.roomId, mpCost: 0 };
    const dist = this.getMoveCostMap(managerId);
    let bestRoom = targetRoomId;
    let best = Infinity;
    for (const rid of standRooms) {
      const c = dist[rid];
      if (Number.isFinite(c) && c < best) {
        best = c;
        bestRoom = rid;
      }
    }
    return { inRange: false, approachRoomId: bestRoom, mpCost: Number.isFinite(best) ? best : 99 };
  }

  /** Cards always cost their printed AP. (Lounge Black Card refunds the AP after the play.) */
  public getCardApCostForRoom(
    cardId: DeckCardId,
    _roomId?: string,
    _actorId: ManagerId = this.playerId,
  ): number {
    return DECK_CARD_CATALOG[cardId].apCost;
  }

  public getRoomSystemBonusK(
    room: RoomState | undefined,
    category: 'fix' | 'hype' | 'network' | 'sabotage',
  ): number {
    if (!room) return 0;
    let bonus = 0;
    const sys = ROOM_SYSTEM_CATALOG[room.id];
    if (sys && sys.category === category && room.water < 3) {
      bonus += sys.bonusK;
    }
    if (this.shipConfig.specialRule === 'deck1_bulkhead' && category === 'fix' && room.deck === 1) {
      bonus += 75;
    }
    if (this.shipConfig.specialRule === 'volatile_demos' && category === 'hype') {
      bonus += 85;
    }
    return bonus;
  }

  public getOnSiteTurfBonusK(room: RoomState | undefined, actorId: ManagerId = this.playerId): number {
    if (!room) return 0;
    // Home Turf: plays that land on your own home room pay extra while it is above water.
    if (this.managers[actorId] && room.ownerId === actorId && room.water < MAX_ROOM_WATER) {
      return 60;
    }
    return 0;
  }

  /**
   * Can the manager pay `mpCost` of walking and still have `actionApNeeded` AP?
   * `canAfford` is true only without Hustling; `hustlesNeeded` says how many
   * 1 AP -> +2 MP conversions would close the gap (99 when even that fails).
   */
  public getMoveAffordability(
    managerId: ManagerId,
    mpCost: number,
    actionApNeeded = 0,
  ): MoveAffordability {
    const m = this.managers[managerId];
    const shortfall = Math.max(0, mpCost - m.mp);
    const hustles = Math.ceil(shortfall / HUSTLE_MP);
    const hustlePossible = m.ap - actionApNeeded >= hustles;
    return {
      canAfford: shortfall === 0 && m.ap >= actionApNeeded,
      mpCost,
      mpAvailable: m.mp,
      hustlesNeeded: hustlePossible ? hustles : 99,
      hustleApNeeded: hustlePossible ? hustles : 99,
      freeStepsUsed: 0,
    };
  }

  // ==================== WATER, CRISIS, BADGE & FLAT $TC MUTATIONS ====================

  public markRoomReinforced(room: RoomState, actorId: ManagerId): number {
    if (!room || room.deck >= this.maxDeck) return 0;
    room.crisis = null;
    room.forecastCrisis = null;
    room.latentDefect = null;
    const newlyReinforced = room.patchState !== 'reinforced';
    room.patchState = 'reinforced';
    room.patchedBy = actorId;
    room.shieldReady = true;
    if (newlyReinforced && actorId === this.playerId && this.playerPerks.has('strict_linter_ci')) {
      return this.addBaseOffer(this.playerId, 115);
    }
    return 0;
  }

  public plantDisguisedAiShortcut(room: RoomState, authorId: ManagerId, fuseTurns = 2): void {
    if (!room || room.deck >= this.maxDeck) return;
    room.crisis = null;
    room.forecastCrisis = null;
    room.patchState = 'patched';
    room.patchedBy = authorId;
    room.shieldReady = false;
    room.latentDefect = {
      authorId,
      turnsLeft: fuseTurns,
    };
  }

  public resolveGitBlameAuthor(rawAuthorId: ManagerId): ManagerId {
    if (
      rawAuthorId === this.playerId &&
      this.playerPerks.has('burner_github') &&
      !this.player.burnerUsed
    ) {
      this.player.burnerUsed = true;
      const scapegoat = this.pickTopRivalVictim(this.playerId);
      if (scapegoat) return scapegoat;
    }
    return rawAuthorId;
  }

  public setRoomCrisis(
    roomId: string,
    kind: CrisisKind,
    ownerId: ManagerId | null,
    turnsLeft = 2,
  ): void {
    const room = this.rooms.find((r) => r.id === roomId);
    if (!room || room.deck >= this.maxDeck) return;
    const normalizedKind: CrisisKind = kind === 'p0_ticket' ? 'sev1_leak' : kind;
    // Reinforced structural steel absorbs 1 natural leak!
    // ...and is used up doing it: the room has to be reinforced again to count toward the save.
    if (normalizedKind === 'sev1_leak' && ownerId === null && room.patchState === 'reinforced') {
      const absorbed = Boolean(room.shieldReady);
      room.shieldReady = false;
      room.patchState = 'none';
      room.patchedBy = null;
      if (absorbed) return;
    }
    if (normalizedKind === 'ai_demo_bomb' && ownerId) {
      this.plantDisguisedAiShortcut(room, ownerId, turnsLeft);
      return;
    }
    const title =
      normalizedKind === 'ai_demo_bomb'
        ? `${ownerId ? RIVAL_PROFILES[ownerId].name : 'AI'} Timebomb`
        : this.rng.pick(CRISIS_TITLES.sev1_leak);
    room.crisis = {
      id: `cr_${this.nextEntityId++}`,
      kind: normalizedKind,
      title,
      turnsLeft,
      ownerId,
    };
  }

  public addRoomWater(roomId: string, delta: number, causedById?: ManagerId): number {
    const room = this.rooms.find((r) => r.id === roomId);
    if (!room || room.deck >= this.maxDeck || delta === 0) return 0;

    if (delta < 0) {
      const before = room.water;
      room.water = Math.max(0, room.water + delta);
      this.recomputeGlobalFloodAndTilt();
      return room.water - before;
    }

    let added = 0;
    for (let i = 0; i < delta; i++) {
      if (room.water < MAX_ROOM_WATER) {
        const wasBelow = room.water < MAX_ROOM_WATER;
        room.water += 1;
        added += 1;
        if (wasBelow && room.water >= MAX_ROOM_WATER) {
          this.handleRoomSubmerged(room);
        }
      } else {
        // Overflow cascade: down through the ladder hatch if there is one, otherwise
        // sideways into the driest neighbouring compartment on the same deck.
        const spill = this.getOverflowTarget(room);
        if (spill) {
          spill.water += 1;
          if (spill.water >= MAX_ROOM_WATER) {
            this.handleRoomSubmerged(spill);
          }
        }
      }
    }

    // Incident AirPods trigger when a Rival floods the player's room!
    if (
      added > 0 &&
      causedById &&
      causedById !== this.playerId &&
      room.ownerId === this.playerId &&
      this.playerPerks.has('incident_airpods') &&
      this.player.status === 'active'
    ) {
      this.addBaseOffer(this.playerId, 90);
    }

    this.recomputeGlobalFloodAndTilt();
    return added;
  }

  private handleRoomSubmerged(room: RoomState): void {
    if (!room.ownerId) return;
    const owner = this.managers[room.ownerId];
    if (!owner || owner.status !== 'active') return;

    owner.submergedPenaltyCount += 1;
    this.addBaseOffer(owner.id, -180);
  }

  public static RIVAL_INCOME_SCALE = 0.7;
  /** The Elite rival (ships 4 and 5) earns closer to a player's rate and gets +1 MP. */
  public static ELITE_INCOME_SCALE = 0.85;
  /** Extra comp (as a share of your package) for escaping as the highest-paid escapee. */
  public static TOP_EARNER_BONUS_RATE = 0.25;
  public topEarnerBonusK = 0;

  // ==================== PUSH-YOUR-LUCK LAYER: HAZARD PAY, SPRINT GOALS, COMBOS ====================

  /** 0-4. Rises with total water aboard; the hull gives out shortly after stage 4. */
  public get floodStage(): number {
    return Math.max(0, Math.min(4, Math.floor(this.totalShipWater / 6)));
  }

  /** Every payout of $50K or more is multiplied by this (+15% per flood stage). */
  public get hazardPayMult(): number {
    return 1 + 0.15 * this.floodStage;
  }

  /** Hazard Pay as it applies to one manager (the Storm Chaser perk counts one stage higher). */
  public getHazardPayMultFor(managerId: ManagerId): number {
    const extra = managerId === this.playerId && this.playerPerks.has('storm_chaser') ? 1 : 0;
    return 1 + 0.15 * (this.floodStage + extra);
  }

  /** What the player would bank by boarding the current chopper right now, and what staying is worth. */
  public getBankPreview(): { chopperNumber: number; bankNowK: number; topEarnerK: number; nextChopperBonusK: number | null } {
    const h = this.helicopter;
    const bankNowK = this.calculateLiveCompBreakdown(this.playerId, h.chopperNumber).totalCompK;
    const next = this.scheduledChoppers.find((c) => !c.departed && c.chopperNumber > h.chopperNumber);
    return {
      chopperNumber: h.chopperNumber,
      bankNowK,
      topEarnerK: Math.round(bankNowK * GameSimulation.TOP_EARNER_BONUS_RATE),
      nextChopperBonusK: next ? next.bonusK : null,
    };
  }

  /** Counts of what the player actually used this voyage (cards, stations, leak choices) for local telemetry. */
  public usageStats: Record<string, number> = {};

  private noteUsage(managerId: ManagerId, key: string): void {
    if (managerId !== this.playerId) return;
    this.usageStats[key] = (this.usageStats[key] ?? 0) + 1;
  }

  /**
   * Card keywords. Each card category has one positional synergy:
   *  - Fix   -> DRY RUN:  +$50K if the play leaves a wet room completely dry.
   *  - Hype  -> VIRAL:    +$45K per rival standing in the room (an audience).
   *  - Network / Sabotage -> LEVERAGE: +$60K while you are NOT the $TC leader.
   */
  public getCardSynergy(
    cardId: DeckCardId,
    room: RoomState,
    waterBefore: number,
    waterAfter: number,
  ): { bonusK: number; label: string } | null {
    const def = DECK_CARD_CATALOG[cardId];
    if (def.selfTarget) return null;
    if (def.category === 'fix') {
      return room.deck < this.maxDeck && waterBefore > 0 && waterAfter === 0
        ? { bonusK: 50, label: 'DRY RUN' }
        : null;
    }
    if (def.category === 'hype') {
      const audience = this.activeManagerIds.filter(
        (id) => id !== this.playerId && this.managers[id].status === 'active' && this.managers[id].roomId === room.id,
      ).length;
      return audience > 0 ? { bonusK: 45 * audience, label: 'VIRAL' } : null;
    }
    return this.getTopLeaderId() !== this.playerId ? { bonusK: 60, label: 'LEVERAGE' } : null;
  }

  /** This round's public Sprint Goal: one bonus, first manager to do it takes it. */
  public roundBounty: {
    kind: 'fix' | 'station';
    roomId: string;
    title: string;
    rewardK: number;
    claimedBy: ManagerId | null;
  } | null = null;

  private rollRoundBounty(): void {
    const leaking = this.getWorkingRooms().filter((r) => r.crisis && r.water < MAX_ROOM_WATER);
    // Stations that rarely get a visit on their own merits make the best goals.
    const stationRooms = ['bridge', 'bilge', 'server', 'platform', 'comms', 'promenade', 'infra']
      .map((id) => this.getRoom(id)!)
      .filter((r) => r && (r.deck >= this.maxDeck || r.water < MAX_ROOM_WATER));
    const preferFix = leaking.length > 0 && this.rng.next() < 0.55;
    if (preferFix) {
      const room = [...leaking].sort((a, b) => b.water - a.water)[0];
      this.roundBounty = {
        kind: 'fix',
        roomId: room.id,
        title: `🎯 SPRINT GOAL: fix the ${room.shortName} leak`,
        rewardK: 200,
        claimedBy: null,
      };
    } else if (stationRooms.length > 0) {
      const room = this.rng.pick(stationRooms);
      this.roundBounty = {
        kind: 'station',
        roomId: room.id,
        title: `🎯 SPRINT GOAL: ${room.systemName} in the ${room.shortName}`,
        rewardK: 180,
        claimedBy: null,
      };
    } else {
      this.roundBounty = null;
    }
  }

  /** Pays the Sprint Goal to the first manager who completes it. Returns the $K paid (0 if not claimed). */
  private claimBountyIfMatched(managerId: ManagerId, kind: 'fix' | 'station', roomId: string): number {
    const b = this.roundBounty;
    if (!b || b.claimedBy || b.kind !== kind || b.roomId !== roomId) return 0;
    b.claimedBy = managerId;
    return this.addBaseOffer(managerId, b.rewardK);
  }

  /**
   * Cross-Functional combo: each action of a category you have not used yet this turn
   * pays a bonus (+$75K for the 2nd distinct category, +$150K for the 3rd).
   */
  private noteActionCategory(managerId: ManagerId, category: string): number {
    const m = this.managers[managerId];
    if (!m) return 0;
    const used = m.turnCategories ?? [];
    if (used.includes(category)) return 0;
    m.turnCategories = [...used, category];
    const distinct = m.turnCategories.length;
    if (distinct < 2) return 0;
    const architect = managerId === this.playerId && this.playerPerks.has('combo_architect') ? 2 : 1;
    return this.addBaseOffer(managerId, (distinct >= 3 ? 150 : 75) * architect);
  }

  /** Shared tail for every scoring action: Sprint Goal and combo bonuses, with their pop-ups. */
  private applyActionBonuses(
    managerId: ManagerId,
    category: string,
    bounty: { kind: 'fix' | 'station'; roomId: string } | null,
  ): SimAnimEvent[] {
    const m = this.managers[managerId];
    const events: SimAnimEvent[] = [];
    const who = m.isPlayer ? '' : `${m.name}: `;
    const bountyK = bounty ? this.claimBountyIfMatched(managerId, bounty.kind, bounty.roomId) : 0;
    if (bountyK > 0) {
      events.push({
        type: 'action_fx',
        actorId: managerId,
        deck: m.deck,
        x: m.x,
        fxKind: 'vest',
        popText: `${who}🎯 SPRINT GOAL +$${bountyK}K!`,
        popColor: '#fde047',
        rewardChip: m.isPlayer ? { kind: 'cash', label: `🎯 +$${bountyK}K` } : undefined,
      });
    }
    const comboK = this.noteActionCategory(managerId, category);
    if (comboK > 0) {
      events.push({
        type: 'action_fx',
        actorId: managerId,
        deck: m.deck,
        x: m.x,
        fxKind: 'vest',
        popText: `${who}🔗 CROSS-FUNCTIONAL +$${comboK}K!`,
        popColor: '#a78bfa',
        rewardChip: m.isPlayer ? { kind: 'cash', label: `🔗 +$${comboK}K` } : undefined,
      });
    }
    return events;
  }

  private static readonly STATION_CATEGORY: Record<StationKind, string> = {
    recruiter_call: 'network',
    captains_log: 'ops',
    stake_seat: 'ops',
    stage_demo: 'hype',
    ai_demo: 'hype',
    reassign: 'sabotage',
    remote_hotfix: 'fix',
    double_shot: 'ops',
    harden: 'fix',
    deep_fix: 'fix',
    run_pump: 'ops',
    cargo_crates: 'ops',
  };

  public addBaseOffer(managerId: ManagerId, amountK: number): number {
    const m = this.managers[managerId];
    if (!m || m.status !== 'active') return 0;
    // Rivals no longer burn AP on walking, so their raw payouts are scaled back to keep
    // an early chopper exit competitive with rivals who stay aboard and keep earning.
    const rivalScale = m.elite ? GameSimulation.ELITE_INCOME_SCALE : GameSimulation.RIVAL_INCOME_SCALE;
    let scaled = !m.isPlayer && amountK > 0 ? amountK * rivalScale : amountK;
    // Hazard Pay: the deeper the ship sits, the more every payout is worth (to everyone).
    if (amountK >= 50) scaled *= this.getHazardPayMultFor(managerId);
    const rounded = Math.round(scaled);
    m.baseOfferK = Math.max(80, m.baseOfferK + rounded);
    return rounded;
  }

  public advanceBadgeTier(managerId: ManagerId, kind: BadgeKind): 0 | 1 | 2 {
    const m = this.managers[managerId];
    if (!m || m.status !== 'active') return 0;
    const cur = m.badgeTiers[kind];
    if (cur === 0) {
      m.badgeTiers[kind] = 1;
      m.badges[kind] = true;
      return 1;
    }
    if (cur === 1) {
      m.badgeTiers[kind] = 2;
      m.badges[kind] = true;
      this.addBaseOffer(managerId, 120);
      return 2;
    }
    return 0;
  }

  public grantBadge(managerId: ManagerId, kind: BadgeKind): boolean {
    return this.advanceBadgeTier(managerId, kind) === 1;
  }

  // ==================== PINNING [P] & 8-CARD PERSONAL KIT CYCLING ====================

  public togglePinHandCard(handUid: string): boolean {
    if (!this.isPlayerTurn) return false;
    const slot = this.playerHand.find((s) => s.uid === handUid && !s.played);
    if (!slot) return false;
    const nextPinned = !slot.pinned;
    for (const s of this.playerHand) {
      s.pinned = false;
    }
    slot.pinned = nextPinned;
    return true;
  }

  public drawPlayerHand(): void {
    let retainedSlot: HandCardInstance | null = null;
    for (const prev of this.playerHand) {
      if (!prev.played && prev.pinned && !retainedSlot) {
        retainedSlot = {
          uid: `hc_${this.nextEntityId++}`,
          cardId: prev.cardId,
          played: false,
          upgraded: this.upgradedCards.has(prev.cardId),
          pinned: false,
        };
      } else {
        this.discardPile.push(prev.cardId);
      }
    }

    const picked: DeckCardId[] = retainedSlot ? [retainedSlot.cardId] : [];
    const drawOne = (predicate?: (id: DeckCardId) => boolean): DeckCardId => {
      if (this.drawPile.length === 0) {
        this.drawPile = this.rng.shuffle(
          this.discardPile.length > 0 ? this.discardPile : this.playerDeckList,
        );
        this.discardPile = [];
      }
      if (predicate) {
        const matchIdx = this.drawPile.findIndex(
          (cid) => predicate(cid) && !picked.includes(cid),
        );
        if (matchIdx >= 0) {
          return this.drawPile.splice(matchIdx, 1)[0];
        }
      }
      const nonDupIdx = this.drawPile.findIndex((cid) => !picked.includes(cid));
      if (nonDupIdx >= 0) {
        return this.drawPile.splice(nonDupIdx, 1)[0];
      }
      return this.drawPile.shift() ?? this.rng.pick(this.playerDeckList);
    };

    const p = this.player;
    if (!picked.some((cid) => DECK_CARD_CATALOG[cid].category === 'fix')) {
      picked.push(drawOne((cid) => DECK_CARD_CATALOG[cid].category === 'fix'));
    }
    if (picked.length < 3) {
      picked.push(
        drawOne((cid) => {
          const b = DECK_CARD_CATALOG[cid].badgeGranted;
          return Boolean(b && (!p.badges[b] || (this.helicopter.chopperNumber >= 2 && p.badgeTiers[b] < 2)));
        }),
      );
    }
    while (picked.length < 3) {
      picked.push(drawOne());
    }

    this.playerHand = picked.slice(0, 3).map((cardId, i) =>
      i === 0 && retainedSlot && retainedSlot.cardId === cardId
        ? retainedSlot
        : {
            uid: `hc_${this.nextEntityId++}`,
            cardId,
            played: false,
            upgraded: this.upgradedCards.has(cardId),
            pinned: false,
          },
    );
  }

  private computeFixExtraK(isRivalRoom: boolean, isUpgraded: boolean, targetRoom?: RoomState): number {
    const pid = this.playerId;
    let extra = isUpgraded ? 80 : 0;
    if (this.player.embargoActive) extra += 150;
    if (pid === 'justin') extra += 75;
    if (pid === 'travis') extra += 70;
    if (this.mutator.id === 'soc2_audit') extra += 70;
    if (this.playerPerks.has('servant_leadership')) extra += 85;
    if (targetRoom?.hasDrainValve && targetRoom.water > 0) extra += 50;
    extra += this.getRoomSystemBonusK(targetRoom, 'fix');
    extra += this.getOnSiteTurfBonusK(targetRoom, pid);
    if (isRivalRoom) {
      extra += (this.mutator.id === 'rto_storm' ? 110 : 75) + (pid === 'michael' ? 70 : 0);
    }
    return extra;
  }

  private computeHypeExtraK(isUpgraded: boolean, targetRoom?: RoomState): number {
    return (
      (isUpgraded ? 80 : 0) +
      (this.player.embargoActive ? 150 : 0) +
      (this.playerId === 'brian' ? 60 : 0) +
      (this.mutator.id === 'hackathon_friday' ? 70 : 0) +
      this.getRoomSystemBonusK(targetRoom, 'hype') +
      this.getOnSiteTurfBonusK(targetRoom, this.playerId)
    );
  }

  private computeNetExtraK(
    isUpgraded: boolean,
    targetOwner?: ManagerId | null,
    targetRoom?: RoomState,
  ): number {
    const bounty =
      this.activeEvent?.id === 'bounty_leader' &&
      targetOwner &&
      targetOwner !== this.playerId &&
      targetOwner === this.getTopLeaderId()
        ? 140
        : 0;
    const exposed =
      targetOwner && targetOwner !== this.playerId && (this.managers[targetOwner]?.exposedTurns ?? 0) > 0
        ? 110
        : 0;
    return (
      (isUpgraded ? 80 : 0) +
      (this.player.embargoActive ? 150 : 0) +
      (this.playerId === 'brian' ? 60 : 0) +
      (this.playerPerks.has('skip_level_snitch') ? 75 : 0) +
      this.getRoomSystemBonusK(targetRoom, 'network') +
      this.getOnSiteTurfBonusK(targetRoom, this.playerId) +
      bounty +
      exposed
    );
  }

  private computeSabExtraK(
    isGrateOrReorg: boolean,
    isUpgraded: boolean,
    targetOwner?: ManagerId | null,
    targetRoom?: RoomState,
  ): number {
    const bounty =
      this.activeEvent?.id === 'bounty_leader' &&
      targetOwner &&
      targetOwner !== this.playerId &&
      targetOwner === this.getTopLeaderId()
        ? 140
        : 0;
    const exposed =
      targetOwner && targetOwner !== this.playerId && (this.managers[targetOwner]?.exposedTurns ?? 0) > 0
        ? 110
        : 0;
    return (
      (isUpgraded ? 80 : 0) +
      (this.player.embargoActive ? 150 : 0) +
      (this.playerId === 'michael' ? 95 : 0) +
      (this.playerPerks.has('skip_level_snitch') ? 75 : 0) +
      (this.playerPerks.has('incident_airpods') ? 80 : 0) +
      (isGrateOrReorg && this.playerPerks.has('raci_ninja') ? 90 : 0) +
      this.getRoomSystemBonusK(targetRoom, 'sabotage') +
      this.getOnSiteTurfBonusK(targetRoom, this.playerId) +
      bounty +
      exposed
    );
  }

  public getCardDisplaySummary(cardId: DeckCardId): CardDisplaySummary {
    const def = DECK_CARD_CATALOG[cardId];
    const p = this.player;
    const pid = this.playerId;
    const isUpgraded = this.upgradedCards.has(cardId);
    const maxMyWater = this.getManagerMaxWater(pid);
    const extraDrain = (pid === 'travis' ? 1 : 0) + (isUpgraded ? 1 : 0);

    let primaryPill = def.statChips[0]?.label ?? '';
    let primaryTone: 'water' | 'hazard' | 'step' =
      def.statChips[0]?.tone === 'hazard'
        ? 'hazard'
        : def.statChips[0]?.tone === 'step'
          ? 'step'
          : 'water';
    let cashVal = 170;

    if (cardId === 'root_cause_patch') {
      primaryPill = `💧 -${1 + extraDrain} Water & Fix`;
      primaryTone = 'water';
      cashVal = 170 + this.computeFixExtraK(false, isUpgraded);
    } else if (cardId === 'bilge_overdrive') {
      primaryPill = `💧 -${2 + extraDrain} Water`;
      primaryTone = 'water';
      cashVal = 165 + this.computeFixExtraK(false, isUpgraded);
    } else if (cardId === 'refactor_sprint') {
      primaryPill = `💧 -${1 + extraDrain} Water & Fix`;
      primaryTone = 'water';
      cashVal = 195 + this.computeFixExtraK(false, isUpgraded);
    } else if (cardId === 'dry_deck_bonus') {
      primaryPill = `🧼 0/4 Dry Bonus`;
      primaryTone = 'water';
      cashVal = 265 + this.computeFixExtraK(false, isUpgraded);
    } else if (cardId === 'full_stack_overhaul') {
      primaryPill = `🏗️ -${3 + extraDrain}🌊 & Ship -1🌊`;
      primaryTone = 'water';
      cashVal = 365 + this.computeFixExtraK(false, isUpgraded);
    } else if (cardId === 'ship_ai_demo') {
      primaryPill = '💣 Plant 2T Bomb';
      primaryTone = 'hazard';
      cashVal = 210 + this.computeHypeExtraK(isUpgraded);
    } else if (cardId === 'keynote_deck') {
      primaryPill = '⚠️ +1🌊 Your Room';
      primaryTone = 'hazard';
      cashVal = 240 + this.computeHypeExtraK(isUpgraded);
    } else if (cardId === 'ai_wrapper_hack') {
      primaryPill = '💣 Leak → 2T Bomb';
      primaryTone = 'hazard';
      cashVal = 220 + this.computeHypeExtraK(isUpgraded);
    } else if (cardId === 'double_keynote') {
      primaryPill = '💣💣 Dual Bombs';
      primaryTone = 'hazard';
      cashVal = 285 + this.computeHypeExtraK(isUpgraded);
    } else if (cardId === 'unicorn_keynote') {
      primaryPill = '🦄 2x Rival Bombs';
      primaryTone = 'hazard';
      cashVal = 420 + this.computeHypeExtraK(isUpgraded);
    } else if (cardId === 'exec_coffee_chat') {
      primaryPill =
        this.playerPerks.has('lounge_black_card') && !p.loungeFreeUsed
          ? '☕ Free Action!'
          : '☕ Safe Lounge';
      primaryTone = 'step';
      cashVal = 190 + this.computeNetExtraK(isUpgraded);
    } else if (cardId === 'code_audit') {
      const hasBomb = this.getWorkingRooms().some(
        (r) => r.crisis?.kind === 'ai_demo_bomb' && r.crisis.ownerId !== pid,
      );
      primaryPill = hasBomb ? '💣 Defuse & Expose' : '🔍 Expose Rival';
      primaryTone = 'water';
      cashVal = (hasBomb ? 245 : 185) + this.computeNetExtraK(isUpgraded);
    } else if (cardId === 'backchannel_ref') {
      primaryPill = '🤝 Calm Room';
      primaryTone = 'step';
      cashVal = 185 + this.computeNetExtraK(isUpgraded);
    } else if (cardId === 'poach_rival_offer') {
      primaryPill = '🏴‍☠️ Steal $95K';
      primaryTone = 'hazard';
      cashVal = 215 + this.computeNetExtraK(isUpgraded);
    } else if (cardId === 'boardroom_coup') {
      primaryPill = '👑 Drain All Rivals';
      primaryTone = 'step';
      cashVal = 375 + this.computeNetExtraK(isUpgraded);
    } else if (cardId === 'flush_grate') {
      const drain = (this.playerPerks.has('raci_ninja') ? 3 : 2) + (isUpgraded ? 1 : 0);
      primaryPill = `💧 -${drain}🌊 Downstairs`;
      primaryTone = 'water';
      cashVal = 170 + this.computeSabExtraK(true, isUpgraded);
    } else if (cardId === 'reorg_ticket') {
      primaryPill = '🔀 Dump on Rival';
      primaryTone = 'hazard';
      cashVal = 175 + this.computeSabExtraK(true, isUpgraded);
    } else if (cardId === 'calendar_blockade') {
      primaryPill = '🔒 Lock Stairs 2T';
      primaryTone = 'hazard';
      cashVal = 145 + this.computeSabExtraK(false, isUpgraded);
    } else if (cardId === 'helipad_bump') {
      primaryPill = '🍌 Boot Off Helipad';
      primaryTone = 'hazard';
      cashVal = 195 + this.computeSabExtraK(false, isUpgraded);
    } else if (cardId === 'hostile_reorg') {
      primaryPill = '⚡ Clear Roof & Lock';
      primaryTone = 'hazard';
      cashVal = 345 + this.computeSabExtraK(false, isUpgraded);
    } else if (cardId === 'fire_pole') {
      primaryPill = '🧯 Slides cost 0 🥾';
      primaryTone = 'step';
      cashVal = 0;
    } else if (cardId === 'sprint_dash') {
      primaryPill = `🥾 +${isUpgraded ? 4 : 3} MP`;
      primaryTone = 'step';
      cashVal = 0;
    } else if (cardId === 'skeleton_key') {
      primaryPill = '🗝️ Pass Locked Ladders';
      primaryTone = 'step';
      cashVal = 0;
    } else if (cardId === 'calendar_hijack') {
      primaryPill = '📅 Act First Next Round';
      primaryTone = 'step';
      cashVal = 120 + this.computeSabExtraK(false, isUpgraded);
    }

    const badgeNeeded = def.badgeGranted && !p.badges[def.badgeGranted] ? def.badgeGranted : null;
    const goldSealAvailable = Boolean(def.badgeGranted && p.badgeTiers[def.badgeGranted] === 1);
    const needGoldForChopper =
      goldSealAvailable &&
      this.helicopter.chopperNumber >= 2 &&
      this.getGoldBadgeCount(pid) < 2;
    const savesCriticalRoom =
      maxMyWater >= 3 &&
      (def.category === 'fix' || cardId === 'flush_grate' || cardId === 'reorg_ticket');

    return {
      primaryPill,
      primaryTone,
      cashPill: cashVal > 0 ? `+$${cashVal}K` : 'Movement',
      apCost: def.apCost,
      range: def.range,
      rangeLabel: def.selfTarget
        ? 'SELF'
        : def.range === 'onsite'
          ? 'ON-SITE'
          : def.range === 'reach1'
            ? 'REACH 1'
            : 'REMOTE',
      badgeNeeded,
      goldSealAvailable,
      recommended: savesCriticalRoom || Boolean(badgeNeeded) || needGoldForChopper,
      recommendLabel: savesCriticalRoom
        ? '★ SAVE ROOM'
        : badgeNeeded
          ? '★ NEW BADGE'
          : '★★ GOLD SEAL',
      hintText: def.targetTag,
      upgraded: isUpgraded,
    };
  }

  public getCardRoomPreviews(cardId: DeckCardId): Record<string, RoomTargetPreview> {
    const out: Record<string, RoomTargetPreview> = {};
    const pid = this.playerId;
    const p = this.player;
    const def = DECK_CARD_CATALOG[cardId];
    const isUpgraded = this.upgradedCards.has(cardId);
    const extraDrain = (pid === 'travis' ? 1 : 0) + (isUpgraded ? 1 : 0);

    const totalApCost = def.apCost;
    const moveCosts = this.getMoveCostMap(pid);
    const playerRoomId = p.roomId;

    // Finalize a preview: `pv.valid` was set by the card rules below to mean "legal
    // target"; split that into playable-now vs playable-after-walking.
    const finalize = (pv: RoomTargetPreview): RoomTargetPreview => {
      const legal = pv.valid;
      const hasAp = p.status === 'active' && p.ap >= totalApCost;
      const inRange = pv.mpCost === 0;
      pv.legalTarget = legal;
      pv.valid = legal && hasAp && inRange;
      pv.validAfterMove = legal && hasAp && !inRange && pv.mpCost <= p.mp;
      if (legal && !pv.valid && !pv.validAfterMove && pv.rewardText) {
        pv.rewardText = !hasAp
          ? `Needs ${totalApCost}⚡`
          : pv.mpCost >= 99
            ? 'Cut off'
            : `Needs ${pv.mpCost} 🥾 (you have ${p.mp})`;
      }
      return pv;
    };

    for (const room of this.rooms) {
      // Where the player must stand for this card's range, and the MP to get there.
      let approachRoomId = playerRoomId;
      let mpCost = 0;
      if (def.selfTarget) {
        mpCost = room.id === playerRoomId ? 0 : 99;
      } else if (def.range !== 'remote') {
        const standRooms = def.range === 'onsite' ? [room.id] : this.getRoomsWithinReach1(room.id);
        if (!standRooms.includes(playerRoomId)) {
          let best = Infinity;
          for (const rid of standRooms) {
            const c = moveCosts[rid];
            if (Number.isFinite(c) && c < best) {
              best = c;
              approachRoomId = rid;
            }
          }
          mpCost = Number.isFinite(best) ? best : 99;
        }
      }
      const canUse = p.status === 'active' && (!def.selfTarget || room.id === playerRoomId);

      const pv: RoomTargetPreview = {
        roomId: room.id,
        valid: false,
        validAfterMove: false,
        legalTarget: false,
        mpCost,
        approachRoomId,
        range: def.range,
        stepCost: mpCost,
        totalApCost,
        waterBefore: room.water,
        waterAfter: room.water,
        headline: room.shortName,
        rewardText: '',
        badgeUnlocked: def.badgeGranted && !p.badges[def.badgeGranted] ? def.badgeGranted : null,
      };

      if (!canUse) {
        out[room.id] = finalize(pv);
        continue;
      }

      const isRivalRoom = Boolean(room.ownerId && room.ownerId !== pid);
      const zeroInboxBonus = (afterW: number) =>
        afterW === 0 && this.playerPerks.has('zero_inbox_trophy') ? 95 : 0;
      const goldBonus =
        def.badgeGranted && p.badgeTiers[def.badgeGranted] === 1 ? 120 : 0;
      const apNote = '';
      const crateNote = room.lootCrate && def.range === 'onsite' ? ' 🎁' : '';

      if (cardId === 'root_cause_patch') {
        if (
          room.deck < this.maxDeck &&
          (room.crisis !== null ||
            room.forecastCrisis !== null ||
            room.water > 0 ||
            room.patchState !== 'reinforced')
        ) {
          const afterW = Math.max(0, room.water - (1 + extraDrain));
          const linterBonus =
            room.patchState !== 'reinforced' && this.playerPerks.has('strict_linter_ci') ? 115 : 0;
          const cash =
            170 +
            this.computeFixExtraK(isRivalRoom, isUpgraded, room) +
            zeroInboxBonus(afterW) +
            linterBonus +
            goldBonus;
          pv.valid = true;
          pv.waterAfter = afterW;
          pv.rewardText = `🛡️ +$${cash}K${crateNote}${apNote}`;
        }
      } else if (cardId === 'bilge_overdrive') {
        if (room.deck < this.maxDeck && room.water > 0) {
          const afterW = Math.max(0, room.water - (2 + extraDrain));
          const cash =
            165 +
            this.computeFixExtraK(isRivalRoom, isUpgraded, room) +
            zeroInboxBonus(afterW) +
            goldBonus;
          pv.valid = true;
          pv.waterAfter = afterW;
          pv.rewardText = `+$${cash}K${crateNote}${apNote}`;
        }
      } else if (cardId === 'refactor_sprint') {
        if (
          room.deck < this.maxDeck &&
          (room.crisis !== null ||
            room.forecastCrisis !== null ||
            room.water > 0 ||
            room.patchState !== 'reinforced' ||
            room.ownerId === pid)
        ) {
          const afterW = Math.max(0, room.water - (1 + extraDrain));
          const linterBonus =
            room.patchState !== 'reinforced' && this.playerPerks.has('strict_linter_ci') ? 115 : 0;
          const cash =
            195 +
            (afterW === 0 ? 35 : 0) +
            this.computeFixExtraK(isRivalRoom, isUpgraded, room) +
            zeroInboxBonus(afterW) +
            linterBonus +
            goldBonus;
          pv.valid = true;
          pv.waterAfter = afterW;
          pv.rewardText = `🛡️ +$${cash}K${crateNote}${apNote}`;
        }
      } else if (cardId === 'dry_deck_bonus') {
        if (room.deck < this.maxDeck) {
          const afterW = Math.max(0, room.water - (1 + extraDrain));
          const base = afterW === 0 ? 265 : 175;
          const linterBonus =
            room.patchState !== 'reinforced' && this.playerPerks.has('strict_linter_ci') ? 115 : 0;
          const cash =
            base +
            this.computeFixExtraK(isRivalRoom, isUpgraded, room) +
            zeroInboxBonus(afterW) +
            linterBonus +
            goldBonus;
          pv.valid = true;
          pv.waterAfter = afterW;
          pv.rewardText = `🛡️ +$${cash}K${crateNote}${apNote}`;
        }
      } else if (cardId === 'full_stack_overhaul') {
        if (room.deck < this.maxDeck) {
          const afterW = Math.max(0, room.water - (3 + extraDrain));
          const linterBonus =
            room.patchState !== 'reinforced' && this.playerPerks.has('strict_linter_ci') ? 115 : 0;
          const cash =
            365 +
            this.computeFixExtraK(isRivalRoom, isUpgraded, room) +
            zeroInboxBonus(afterW) +
            linterBonus +
            goldBonus;
          pv.valid = true;
          pv.waterAfter = afterW;
          pv.rewardText = `🛡️ +$${cash}K${crateNote} • 2⚡`;
        }
      } else if (cardId === 'ship_ai_demo') {
        if (room.deck < this.maxDeck) {
          const cash = 210 + this.computeHypeExtraK(isUpgraded, room) + goldBonus;
          pv.valid = true;
          pv.waterAfter = Math.max(0, room.water - 1);
          pv.rewardText = `🤫 +$${cash}K${crateNote}${apNote}`;
        }
      } else if (cardId === 'keynote_deck') {
        if (room.deck < this.maxDeck) {
          const home = this.getManagerOwnedRooms(pid)[0] ?? room;
          const cash = 240 + this.computeHypeExtraK(isUpgraded, room) + goldBonus;
          pv.valid = true;
          pv.isDanger = home.water + 1 >= MAX_ROOM_WATER;
          pv.rewardText = `+$${cash}K${crateNote}${apNote}`;
        }
      } else if (cardId === 'ai_wrapper_hack') {
        if (room.deck < this.maxDeck) {
          const cash = 220 + this.computeHypeExtraK(isUpgraded, room) + goldBonus;
          pv.valid = true;
          pv.waterAfter = Math.max(0, room.water - 1);
          pv.rewardText = `🤫 +$${cash}K${crateNote}${apNote}`;
        }
      } else if (cardId === 'double_keynote') {
        if (room.deck < this.maxDeck) {
          const cash = 285 + this.computeHypeExtraK(isUpgraded, room) + goldBonus;
          pv.valid = true;
          pv.rewardText = `🤫 +$${cash}K${crateNote}${apNote}`;
        }
      } else if (cardId === 'unicorn_keynote') {
        if (room.deck < this.maxDeck) {
          const cash = 420 + this.computeHypeExtraK(isUpgraded, room) + goldBonus;
          pv.valid = true;
          pv.rewardText = `🤫 +$${cash}K${crateNote} • 2⚡`;
        }
      } else if (cardId === 'exec_coffee_chat') {
        if (room.id === 'recruiter_lounge') {
          const cash = 190 + this.computeNetExtraK(isUpgraded, null, room) + goldBonus;
          pv.valid = true;
          pv.rewardText = `+$${cash}K${apNote}`;
        }
      } else if (cardId === 'code_audit') {
        if (
          room.deck < this.maxDeck &&
          (isRivalRoom || room.patchState === 'patched' || room.crisis?.kind === 'ai_demo_bomb')
        ) {
          const suspectPatch = room.patchState === 'patched' && room.patchedBy !== pid;
          const cash =
            (suspectPatch ? 260 : 185) +
            this.computeNetExtraK(isUpgraded, room.ownerId, room) +
            goldBonus;
          pv.valid = true;
          pv.rewardText = `🔍 +$${cash}K+${crateNote}${apNote}`;
        }
      } else if (cardId === 'backchannel_ref') {
        if (room.id === 'recruiter_lounge' || (room.deck < this.maxDeck && room.water <= 1)) {
          const cash = 185 + this.computeNetExtraK(isUpgraded, room.ownerId, room) + goldBonus;
          pv.valid = true;
          pv.rewardText = `+$${cash}K${crateNote}${apNote}`;
        }
      } else if (cardId === 'poach_rival_offer') {
        if (room.deck < this.maxDeck && isRivalRoom) {
          const cash = 215 + this.computeNetExtraK(isUpgraded, room.ownerId, room) + goldBonus;
          pv.valid = true;
          pv.rewardText = `+$${cash}K${crateNote}${apNote}`;
        }
      } else if (cardId === 'boardroom_coup') {
        if (room.id === 'recruiter_lounge' || (room.deck < this.maxDeck && isRivalRoom)) {
          const cash = 375 + this.computeNetExtraK(isUpgraded, room.ownerId, room) + goldBonus;
          pv.valid = true;
          pv.rewardText = `+$${cash}K${crateNote} • 2⚡`;
        }
      } else if (cardId === 'flush_grate') {
        if (room.deck > 1 && room.deck < this.maxDeck && room.water > 0) {
          const amt = Math.min(
            room.water,
            (this.playerPerks.has('raci_ninja') ? 3 : 2) + (isUpgraded ? 1 : 0),
          );
          const afterW = Math.max(0, room.water - amt);
          const cash =
            170 +
            this.computeSabExtraK(true, isUpgraded, room.ownerId, room) +
            zeroInboxBonus(afterW);
          pv.valid = true;
          pv.waterAfter = afterW;
          pv.rewardText = `+$${cash}K${crateNote}${apNote}`;
        }
      } else if (cardId === 'reorg_ticket') {
        if (room.deck < this.maxDeck && (room.crisis !== null || room.water > 0)) {
          const afterW = Math.max(0, room.water - 1);
          const cash =
            175 +
            this.computeSabExtraK(true, isUpgraded, room.ownerId, room) +
            zeroInboxBonus(afterW);
          pv.valid = true;
          pv.waterAfter = afterW;
          pv.rewardText = `+$${cash}K${crateNote}${apNote}`;
        }
      } else if (cardId === 'calendar_blockade') {
        // Locks the ladder going UP out of the clicked room (only where a ladder exists).
        if (room.deck < this.maxDeck && ladderExists(room.col, room.deck)) {
          const alreadyLocked = this.isLadderLocked(room.col, room.deck);
          if (!alreadyLocked) {
            const cash = 145 + this.computeSabExtraK(false, isUpgraded, room.ownerId, room);
            pv.valid = true;
            pv.rewardText = `+$${cash}K`;
          }
        }
      } else if (cardId === 'helipad_bump') {
        const rivalOnPad = this.activeManagerIds.some(
          (id) => id !== pid && this.managers[id].status === 'active' && this.managers[id].roomId === 'helipad',
        );
        if ((room.id === 'helipad' && rivalOnPad) || (room.deck < this.maxDeck && isRivalRoom)) {
          const cash = 195 + this.computeSabExtraK(false, isUpgraded, room.ownerId, room);
          pv.valid = true;
          pv.rewardText = `+$${cash}K${crateNote}${apNote}`;
        }
      } else if (cardId === 'hostile_reorg') {
        if (room.id === 'helipad' || room.deck < this.maxDeck) {
          const cash = 345 + this.computeSabExtraK(false, isUpgraded, room.ownerId, room);
          pv.valid = true;
          pv.rewardText = `+$${cash}K${crateNote} • 2⚡`;
        }
      } else if (cardId === 'fire_pole') {
        pv.valid = true;
        pv.rewardText = '🧯 Ladder slides cost 0 🥾 this turn';
      } else if (cardId === 'sprint_dash') {
        pv.valid = true;
        pv.rewardText = `🥾 +${isUpgraded ? 4 : 3} MP now`;
      } else if (cardId === 'skeleton_key') {
        pv.valid = true;
        pv.rewardText = `🗝️ Ignore locked ladders this turn${isUpgraded ? ' & +1 🥾' : ''}`;
      } else if (cardId === 'calendar_hijack') {
        const cash = 120 + this.computeSabExtraK(false, isUpgraded);
        pv.valid = !this.initiativeClaims.includes(pid);
        pv.rewardText = `📅 Act FIRST next round & +$${cash}K`;
      }

      // Show the card's keyword synergy when this play would trigger it.
      if (pv.valid && pv.rewardText) {
        const syn = this.getCardSynergy(cardId, room, pv.waterBefore, pv.waterAfter);
        if (syn) pv.rewardText += ` ✦ ${syn.label} +$${syn.bonusK}K`;
      }

      out[room.id] = finalize(pv);
    }

    return out;
  }

  /**
   * Best room to play a card on, counting rooms the player can walk into range of
   * with the MP they have (playHandCard walks there automatically). Closer wins ties.
   */
  public getBestTargetForCard(cardId: DeckCardId): string | null {
    const previews = this.getCardRoomPreviews(cardId);
    const validList = Object.values(previews).filter((pv) => pv.valid || pv.validAfterMove);
    if (validList.length === 0) return null;

    validList.sort((a, b) => {
      const rmA = this.rooms.find((r) => r.id === a.roomId)!;
      const rmB = this.rooms.find((r) => r.id === b.roomId)!;
      const score = (pv: RoomTargetPreview, rm: RoomState) => {
        // Every boot spent walking is a boot not spent positioning for the next objective.
        let s = 100 + (rm.lootCrate ? 55 : 0) - pv.mpCost * 14;
        if (DECK_CARD_CATALOG[cardId].category === 'fix') {
          if (rm.ownerId === this.playerId) s += rm.water * 35 + (rm.crisis ? 30 : 0);
          else if (rm.ownerId) s += 45;
        } else if (DECK_CARD_CATALOG[cardId].category === 'hype') {
          if (rm.ownerId && rm.ownerId !== this.playerId) s += 50;
        } else if (cardId === 'code_audit') {
          if (rm.crisis?.kind === 'ai_demo_bomb') s += 65;
        } else if ((cardId === 'helipad_bump' || cardId === 'hostile_reorg') && rm.id === 'helipad') {
          s += 80;
        }
        return s;
      };
      return score(b, rmB) - score(a, rmA);
    });
    return validList[0].roomId;
  }

  /**
   * Play a hand card on a room. Cards cost their printed AP only. If the player is
   * not yet in range but can walk there with the MP they have, they walk first
   * (spending MP), then the card resolves.
   */
  public playHandCard(handUid: string, targetRoomId: string): SimAnimEvent[] {
    if (!this.isPlayerTurn) return [];
    const slot = this.playerHand.find((c) => c.uid === handUid && !c.played);
    if (!slot) return [];

    const def = DECK_CARD_CATALOG[slot.cardId];
    const pid = this.playerId;
    const p = this.player;
    // Movement / tempo tricks always resolve on the player's own room.
    const resolvedTargetId = def.selfTarget ? p.roomId : targetRoomId;

    const previews = this.getCardRoomPreviews(slot.cardId);
    const pv = previews[resolvedTargetId];
    if (!pv || !(pv.valid || pv.validAfterMove)) return [];

    const room = this.rooms.find((r) => r.id === resolvedTargetId)!;
    const apCost = pv.totalApCost;
    if (p.ap < apCost) return [];

    const events: SimAnimEvent[] = [];
    const isUpgraded = Boolean(slot.upgraded);
    const isRivalRoom = Boolean(room.ownerId && room.ownerId !== pid);
    const extraDrain = (pid === 'travis' ? 1 : 0) + (isUpgraded ? 1 : 0);

    // Pure movement cards stay undoable; everything else commits the turn so far.
    const isMovementTrick =
      slot.cardId === 'fire_pole' || slot.cardId === 'sprint_dash' || slot.cardId === 'skeleton_key';
    if (isMovementTrick) {
      this.recordUndoPoint(pid);
    } else {
      if (pv.validAfterMove) {
        events.push(...this.walkManagerTo(pid, pv.approachRoomId));
        if (p.roomId !== pv.approachRoomId) return events;
      }
      this.commitPlayerAction(pid);
    }

    const fixBonus = this.computeFixExtraK(isRivalRoom, isUpgraded, room);
    const hypeBonus = this.computeHypeExtraK(isUpgraded, room);
    const netBonus = this.computeNetExtraK(isUpgraded, room.ownerId, room);
    const sabGrateBonus = this.computeSabExtraK(true, isUpgraded, room.ownerId, room);
    const sabOtherBonus = this.computeSabExtraK(false, isUpgraded, room.ownerId, room);

    const remoteCard = def.range !== 'onsite';

    p.ap -= apCost;
    if (
      room.id === 'recruiter_lounge' &&
      this.playerPerks.has('lounge_black_card') &&
      !p.loungeFreeUsed
    ) {
      p.loungeFreeUsed = true;
      p.ap += 1;
    }

    slot.played = true;
    slot.pinned = false;

    // Main Bilge Room System (`infra` < 3/4 water): Fix cards also drain -1🌊 from floodiest other room!
    const triggerInfraSecondaryDrain = () => {
      if (room.id === 'infra' && room.water < 3) {
        const other = [...this.getWorkingRooms()]
          .filter((r) => r.id !== room.id && r.water > 0)
          .sort((a, b) => b.water - a.water)[0];
        if (other) this.addRoomWater(other.id, -1);
      }
    };

    let cashGained = 0;
    let relicPing: PerkId | undefined;
    let fxKind: 'fix' | 'grift' | 'sabotage' | 'whistleblow' | 'splash' | 'shutter' | 'vest' = 'fix';
    let popColor = '#4ade80';

    if (slot.cardId === 'root_cause_patch') {
      const linterGain = this.markRoomReinforced(room, pid);
      this.addRoomWater(room.id, -(1 + extraDrain));
      triggerInfraSecondaryDrain();
      p.stats.realFixes++;
      if (isRivalRoom && room.ownerId) this.addBaseOffer(room.ownerId, -60);
      if (this.playerPerks.has('servant_leadership')) relicPing = 'servant_leadership';
      cashGained = this.addBaseOffer(pid, 170 + fixBonus) + linterGain;
    } else if (slot.cardId === 'bilge_overdrive') {
      this.addRoomWater(room.id, -(2 + extraDrain));
      triggerInfraSecondaryDrain();
      p.stats.realFixes++;
      p.stats.bails++;
      if (this.playerPerks.has('servant_leadership')) relicPing = 'servant_leadership';
      cashGained = this.addBaseOffer(pid, 165 + fixBonus);
    } else if (slot.cardId === 'refactor_sprint') {
      const linterGain = this.markRoomReinforced(room, pid);
      this.addRoomWater(room.id, -(1 + extraDrain));
      triggerInfraSecondaryDrain();
      p.stats.realFixes++;
      if (this.playerPerks.has('servant_leadership')) relicPing = 'servant_leadership';
      cashGained = this.addBaseOffer(pid, 195 + (room.water === 0 ? 35 : 0) + fixBonus) + linterGain;
    } else if (slot.cardId === 'dry_deck_bonus') {
      const linterGain = this.markRoomReinforced(room, pid);
      this.addRoomWater(room.id, -(1 + extraDrain));
      triggerInfraSecondaryDrain();
      p.stats.realFixes++;
      cashGained = this.addBaseOffer(pid, (room.water === 0 ? 265 : 175) + fixBonus) + linterGain;
    } else if (slot.cardId === 'full_stack_overhaul') {
      const linterGain = this.markRoomReinforced(room, pid);
      this.addRoomWater(room.id, -(3 + extraDrain));
      for (const other of this.getWorkingRooms()) {
        if (other.id !== room.id && other.water > 0) {
          this.addRoomWater(other.id, -1);
        }
      }
      p.stats.realFixes += 2;
      p.stats.bails++;
      if (this.playerPerks.has('servant_leadership')) relicPing = 'servant_leadership';
      cashGained = this.addBaseOffer(pid, 365 + fixBonus) + linterGain;
    } else if (slot.cardId === 'ship_ai_demo') {
      const fuse = this.mutator.id === 'hackathon_friday' ? 1 : 2;
      if (room.water > 0) this.addRoomWater(room.id, -1);
      this.plantDisguisedAiShortcut(room, pid, fuse);
      p.stats.aiDemos++;
      cashGained = this.addBaseOffer(pid, 210 + hypeBonus);
      fxKind = 'grift';
      popColor = '#fde047';
    } else if (slot.cardId === 'keynote_deck') {
      const home = this.getManagerOwnedRooms(pid)[0] ?? room;
      this.addRoomWater(home.id, 1);
      p.stats.aiDemos++;
      cashGained = this.addBaseOffer(pid, 240 + hypeBonus);
      fxKind = 'grift';
      popColor = '#fde047';
    } else if (slot.cardId === 'ai_wrapper_hack') {
      const fuse = this.mutator.id === 'hackathon_friday' ? 1 : 2;
      if (room.water > 0) this.addRoomWater(room.id, -1);
      this.plantDisguisedAiShortcut(room, pid, fuse);
      p.stats.aiDemos++;
      cashGained = this.addBaseOffer(pid, 220 + hypeBonus);
      fxKind = 'grift';
      popColor = '#fde047';
    } else if (slot.cardId === 'double_keynote') {
      const fuse = this.mutator.id === 'hackathon_friday' ? 1 : 2;
      if (room.water > 0) this.addRoomWater(room.id, -1);
      this.plantDisguisedAiShortcut(room, pid, fuse);
      const otherRivalRoom = this.getWorkingRooms().find(
        (r) => r.id !== room.id && r.ownerId !== pid && !r.latentDefect,
      );
      if (otherRivalRoom) {
        this.plantDisguisedAiShortcut(otherRivalRoom, pid, fuse);
      }
      p.stats.aiDemos += 2;
      cashGained = this.addBaseOffer(pid, 285 + hypeBonus);
      fxKind = 'grift';
      popColor = '#fde047';
    } else if (slot.cardId === 'unicorn_keynote') {
      const fuse = this.mutator.id === 'hackathon_friday' ? 1 : 2;
      if (room.deck < this.maxDeck) {
        if (room.water > 0) this.addRoomWater(room.id, -1);
        this.plantDisguisedAiShortcut(room, pid, fuse);
      }
      const otherRivalRoom = this.getWorkingRooms().find(
        (r) => r.id !== room.id && r.ownerId !== pid && !r.latentDefect,
      );
      if (otherRivalRoom) {
        this.plantDisguisedAiShortcut(otherRivalRoom, pid, fuse);
      }
      p.stats.aiDemos += 2;
      cashGained = this.addBaseOffer(pid, 420 + hypeBonus);
      fxKind = 'grift';
      popColor = '#fde047';
    } else if (slot.cardId === 'exec_coffee_chat') {
      p.recruiterCalledThisSprint = true;
      cashGained = this.addBaseOffer(pid, 190 + netBonus);
      fxKind = 'grift';
      popColor = '#38bdf8';
    } else if (slot.cardId === 'code_audit') {
      const defect = room.latentDefect;
      const hadHiddenShortcut = Boolean(defect && defect.authorId !== pid);
      const hadBomb = room.crisis?.kind === 'ai_demo_bomb' && room.crisis.ownerId !== pid;
      if (room.ownerId && room.ownerId !== pid && this.managers[room.ownerId]) {
        this.managers[room.ownerId].exposedTurns = 2;
      }
      if (hadHiddenShortcut || hadBomb) {
        const rawAuthor = defect?.authorId ?? room.crisis?.ownerId;
        const culprit = rawAuthor ? this.resolveGitBlameAuthor(rawAuthor) : undefined;
        const linterGain = this.markRoomReinforced(room, pid);
        p.stats.whistleblows++;
        this.shortcutsCaughtByPlayer++;
        if (culprit && this.managers[culprit]?.status === 'active') {
          this.managers[culprit].exposedTurns = 2;
          this.addBaseOffer(culprit, -220);
        }
        if (this.playerPerks.has('thought_leader_podcast')) {
          cashGained += this.addBaseOffer(pid, 110);
          relicPing = 'thought_leader_podcast';
        }
        cashGained += this.addBaseOffer(pid, 300 + netBonus) + linterGain;
      } else {
        const linterGain =
          room.patchState === 'patched' ? this.markRoomReinforced(room, pid) : 0;
        cashGained += this.addBaseOffer(pid, 185 + netBonus) + linterGain;
      }
      fxKind = 'whistleblow';
      popColor = '#38bdf8';
    } else if (slot.cardId === 'backchannel_ref') {
      cashGained = this.addBaseOffer(pid, 185 + netBonus);
      fxKind = 'fix';
      popColor = '#38bdf8';
    } else if (slot.cardId === 'poach_rival_offer') {
      if (room.ownerId && room.ownerId !== pid) {
        this.addBaseOffer(room.ownerId, -95);
      }
      cashGained = this.addBaseOffer(pid, 215 + netBonus);
      fxKind = 'whistleblow';
      popColor = '#38bdf8';
    } else if (slot.cardId === 'boardroom_coup') {
      for (const rid of this.activeManagerIds) {
        if (rid !== pid && this.managers[rid].status === 'active') {
          this.addBaseOffer(rid, -85);
        }
      }
      cashGained = this.addBaseOffer(pid, 375 + netBonus);
      fxKind = 'whistleblow';
      popColor = '#38bdf8';
    } else if (slot.cardId === 'flush_grate') {
      const lower = this.getRoomBelow(room);
      const amt = Math.min(
        room.water,
        (this.playerPerks.has('raci_ninja') ? 3 : 2) + (isUpgraded ? 1 : 0),
      );
      this.addRoomWater(room.id, -amt);
      if (lower) this.addRoomWater(lower.id, amt, pid);
      room.grateOpenTurns = 1;
      cashGained = this.addBaseOffer(pid, 170 + sabGrateBonus);
      if (this.playerPerks.has('raci_ninja')) relicPing = 'raci_ninja';
      fxKind = 'splash';
      popColor = '#e879f9';
    } else if (slot.cardId === 'reorg_ticket') {
      const victim = this.pickTopRivalVictim(pid);
      const destRoom = victim ? this.getManagerOwnedRooms(victim)[0] : undefined;
      const movedCrisis = room.crisis;
      room.crisis = null;
      const shoveW = this.playerPerks.has('raci_ninja') ? 2 : 1;
      if (room.water > 0) this.addRoomWater(room.id, -Math.min(room.water, shoveW));
      if (destRoom) {
        this.addRoomWater(destRoom.id, shoveW, pid);
        if (movedCrisis && !destRoom.crisis) {
          destRoom.crisis = { ...movedCrisis, ownerId: pid };
        } else if (!destRoom.crisis) {
          this.setRoomCrisis(destRoom.id, 'sev1_leak', pid);
        }
      }
      p.stats.ticketsReassigned++;
      cashGained = this.addBaseOffer(pid, 175 + sabGrateBonus);
      fxKind = 'sabotage';
      popColor = '#e879f9';
    } else if (slot.cardId === 'calendar_blockade') {
      p.stats.shuttersPulled++;
      this.shutters.push({
        col: room.col,
        betweenDeckLow: room.deck,
        turnsLeft: 2,
        pulledBy: pid,
      });
      cashGained = this.addBaseOffer(pid, 145 + sabOtherBonus);
      fxKind = 'shutter';
      popColor = '#e879f9';
    } else if (slot.cardId === 'helipad_bump') {
      const padRivals = this.activeManagerIds.filter(
        (id) => id !== pid && this.managers[id].status === 'active' && this.managers[id].roomId === 'helipad',
      );
      if (padRivals.length > 0) {
        const dest = this.getBumpDestinationRoom();
        for (const rid of padRivals) {
          events.push(...this.teleportManager(rid, dest.id));
          if (isUpgraded) this.addBaseOffer(rid, -90);
        }
      } else if (room.deck < this.maxDeck) {
        this.addRoomWater(room.id, 1, pid);
        if (room.ownerId && room.ownerId !== pid) this.addBaseOffer(room.ownerId, -70);
      }
      cashGained = this.addBaseOffer(pid, 195 + sabOtherBonus);
      fxKind = 'sabotage';
      popColor = '#e879f9';
    } else if (slot.cardId === 'hostile_reorg') {
      const topRivals = this.activeManagerIds.filter(
        (id) => id !== pid && this.managers[id].status === 'active' && this.managers[id].deck === this.maxDeck,
      );
      const dest = this.getBumpDestinationRoom();
      for (const rid of topRivals) {
        events.push(...this.teleportManager(rid, dest.id));
      }
      // Lock the top segment of the ladder in the clicked column (east ladder for the Helipad).
      const lockDeck = clampLadderLowDeck(room.col, this.maxDeck - 1);
      if (lockDeck !== null && !this.isLadderLocked(room.col, lockDeck)) {
        this.shutters.push({ col: room.col, betweenDeckLow: lockDeck, turnsLeft: 2, pulledBy: pid });
      }
      cashGained = this.addBaseOffer(pid, 345 + sabOtherBonus);
      fxKind = 'sabotage';
      popColor = '#e879f9';
    } else if (slot.cardId === 'fire_pole') {
      p.firePoleActive = true;
      fxKind = 'vest';
      popColor = '#38bdf8';
    } else if (slot.cardId === 'sprint_dash') {
      p.mp += isUpgraded ? 4 : 3;
      fxKind = 'vest';
      popColor = '#38bdf8';
    } else if (slot.cardId === 'skeleton_key') {
      p.skeletonKeyActive = true;
      if (isUpgraded) p.mp += 1;
      fxKind = 'vest';
      popColor = '#38bdf8';
    } else if (slot.cardId === 'calendar_hijack') {
      this.claimInitiative(pid);
      cashGained = this.addBaseOffer(pid, 120 + this.computeSabExtraK(false, isUpgraded));
      fxKind = 'shutter';
      popColor = '#e879f9';
    }

    // Zero-Inbox Trophy triggers whenever a working room ends at 0/4 Dry!
    if (
      room.deck < this.maxDeck &&
      room.water === 0 &&
      this.playerPerks.has('zero_inbox_trophy') &&
      (def.category === 'fix' || slot.cardId === 'flush_grate' || slot.cardId === 'reorg_ticket')
    ) {
      cashGained += this.addBaseOffer(pid, 95);
      relicPing = 'zero_inbox_trophy';
    }

    // Consume Viral Embargo after boosting this card!
    p.embargoActive = false;

    // Crates are claimed by walking in (see walkManagerTo), never by the card itself.
    const crateBit = '';

    let tierUnlocked: 0 | 1 | 2 = 0;
    if (def.badgeGranted) {
      tierUnlocked = this.advanceBadgeTier(pid, def.badgeGranted);
      if (tierUnlocked === 2) {
        cashGained += 120;
      }
    }

    const trickText: Partial<Record<DeckCardId, string>> = {
      fire_pole: '🧯 FIRE POLE: SLIDES COST 0 🥾!',
      sprint_dash: `🥾 SPRINT +${isUpgraded ? 4 : 3} MP!`,
      skeleton_key: '🗝️ SKELETON KEY: LOCKS IGNORED!',
    };
    const popText =
      trickText[slot.cardId] ??
      (slot.cardId === 'calendar_hijack'
        ? `📅 FIRST NEXT ROUND +$${cashGained}K!`
        : tierUnlocked === 1
          ? `+$${cashGained}K & ★${def.badgeGranted!.toUpperCase()}${crateBit}!`
          : tierUnlocked === 2
            ? `+$${cashGained}K & ★★GOLD ${def.badgeGranted!.toUpperCase()}${crateBit}!`
            : `+$${cashGained}K${crateBit}`);

    const fxOnSelf = !remoteCard || def.selfTarget;
    events.push({
      type: 'action_fx',
      actorId: pid,
      deck: fxOnSelf ? p.deck : room.deck,
      x:
        slot.cardId === 'calendar_blockade'
          ? STAIR_COLS[room.col]
          : fxOnSelf
            ? p.x
            : room.x + room.width * 0.5,
      fxKind,
      popText,
      popColor,
      relicPing,
      rewardChip: isMovementTrick
        ? undefined
        : {
            kind: tierUnlocked > 0 ? 'stamp' : 'cash',
            label: popText,
          },
    });

    this.noteUsage(pid, `card:${slot.cardId}`);
    const synergy = isMovementTrick ? null : this.getCardSynergy(slot.cardId, room, pv.waterBefore, room.water);
    if (synergy) {
      const paid = this.addBaseOffer(pid, synergy.bonusK);
      events.push({
        type: 'action_fx',
        actorId: pid,
        deck: p.deck,
        x: p.x,
        fxKind: 'vest',
        popText: `✦ ${synergy.label} +$${paid}K!`,
        popColor: '#5eead4',
        rewardChip: { kind: 'cash', label: `✦ ${synergy.label} +$${paid}K` },
      });
    }
    if (!isMovementTrick) {
      events.push(
        ...this.applyActionBonuses(
          pid,
          def.category,
          def.category === 'fix' ? { kind: 'fix', roomId: room.id } : null,
        ),
      );
    }
    return events;
  }

  public pickTopRivalVictim(selfId: ManagerId): ManagerId | undefined {
    const rivals = this.activeManagerIds.filter(
      (rid) => rid !== selfId && this.managers[rid].status === 'active',
    );
    rivals.sort(
      (a, b) =>
        this.calculateLiveCompBreakdown(b).totalCompK -
        this.calculateLiveCompBreakdown(a).totalCompK,
    );
    return rivals[0];
  }

  // ==================== MOVEMENT (MP), HUSTLE & STATION ACTIONS ====================

  /**
   * Walk a manager toward a room, spending MP leg by leg. Stops early when MP runs
   * out (partial move). Emits one `move_step` per leg and claims any crate in a
   * room the moment they step into it.
   */
  public walkManagerTo(
    managerId: ManagerId,
    targetRoomId: string,
    targetX?: number,
    opts: { allowPartial?: boolean } = {},
  ): SimAnimEvent[] {
    const m = this.managers[managerId];
    if (!m || m.status !== 'active') return [];
    const path = this.findShortestPath(managerId, targetRoomId, targetX);
    if (!path.reachable || path.blocked) return [];
    if (!opts.allowPartial && path.mpCost > m.mp) return [];

    const events: SimAnimEvent[] = [];
    for (const seg of path.segments) {
      if (seg.mpCost > m.mp) break;
      const toRoom = this.getRoom(seg.toRoomId)!;
      const fromRoomId = m.roomId;
      m.mp -= seg.mpCost;
      m.roomId = toRoom.id;
      m.deck = toRoom.deck;
      const last = seg.waypoints[seg.waypoints.length - 1];
      m.x = last ? last.x : this.getManagerSlotX(managerId, toRoom);
      if (fromRoomId === 'helipad' && toRoom.id !== 'helipad') m.seatStaked = false;
      events.push({
        type: 'move_step',
        actorId: managerId,
        fromRoomId: seg.fromRoomId,
        toRoomId: seg.toRoomId,
        travel: seg.travel,
        mpCost: seg.mpCost,
        mpLeft: m.mp,
        waypoints: seg.waypoints.map((w) => ({ ...w })),
      });
      if (seg.travel !== 'walk' && toRoom.lootCrate) {
        const crateBit = this.collectRoomCrateIfPresent(managerId, toRoom);
        if (crateBit) {
          // Revealing the crate's contents is hidden information: no undoing past it.
          this.commitPlayerAction(managerId);
          events.push({
            type: 'action_fx',
            actorId: managerId,
            deck: m.deck,
            x: m.x,
            fxKind: 'vest',
            popText: m.isPlayer ? `🎁 CRATE SNATCHED${crateBit}` : `🎁 ${m.name} SNATCHED THE CRATE!`,
            popColor: '#fde047',
          });
        }
      }
    }
    // Stopped short in a room that is not the destination: stand in that room's slot.
    if (m.roomId !== targetRoomId) {
      const here = this.getRoom(m.roomId);
      if (here) m.x = this.getManagerSlotX(managerId, here);
    }
    return events;
  }

  /** Instantly relocate a manager (VIP hop, getting bumped off the roof). Costs no MP. */
  public teleportManager(managerId: ManagerId, targetRoomId: string): SimAnimEvent[] {
    const m = this.managers[managerId];
    const room = this.getRoom(targetRoomId);
    if (!m || !room) return [];
    if (m.roomId === 'helipad' && room.id !== 'helipad') m.seatStaked = false;
    m.roomId = room.id;
    m.deck = room.deck;
    m.x = this.getManagerSlotX(managerId, room);
    return [{ type: 'move', actorId: managerId, waypoints: [{ deck: m.deck, x: m.x }] }];
  }

  /** Where bumped managers land: the Cargo Hold if it is above water, else the driest Deck 1 room. */
  public getBumpDestinationRoom(): RoomState {
    const deck1 = this.getWorkingRooms()
      .filter((r) => r.deck === 1)
      .sort((a, b) => a.water - b.water || b.col - a.col);
    return deck1[0] ?? this.getWorkingRooms()[0];
  }

  /** Walk into a room if needed (and affordable) before an on-site action. */
  private approachForAction(managerId: ManagerId, roomId: string): SimAnimEvent[] {
    const m = this.managers[managerId];
    if (!m || m.roomId === roomId) return [];
    return this.walkManagerTo(managerId, roomId);
  }

  /**
   * Move the player. Costs the path's MP (never AP). Without enough MP the player
   * walks as far along the route as their MP allows (a partial move).
   */
  public movePlayerToRoom(targetRoomId: string, targetX?: number): SimAnimEvent[] {
    if (!this.isPlayerTurn) return [];
    const p = this.player;
    if (!p || p.status !== 'active') return [];
    const path = this.findShortestPath(this.playerId, targetRoomId, targetX);
    if (!path.reachable || path.blocked) return [];
    if (path.segments.length === 0) return [];
    if (path.segments[0].mpCost > p.mp) return [];

    this.recordUndoPoint(this.playerId);
    const events = this.walkManagerTo(this.playerId, targetRoomId, targetX, { allowPartial: true });
    if (events.length === 0) this.undoStack.pop();
    return events;
  }

  public canHustle(managerId: ManagerId = this.playerId): boolean {
    const m = this.managers[managerId];
    if (!m || m.status !== 'active' || m.ap < 1) return false;
    return managerId !== this.playerId || this.isPlayerTurn;
  }

  /** Hustle: spend 1 AP for +2 MP, as often as you have AP. */
  public hustle(managerId: ManagerId = this.playerId): SimAnimEvent[] {
    if (!this.canHustle(managerId)) return [];
    const m = this.managers[managerId];
    this.recordUndoPoint(managerId);
    m.ap -= 1;
    m.mp += HUSTLE_MP;
    return [
      {
        type: 'action_fx',
        actorId: managerId,
        deck: m.deck,
        x: m.x,
        fxKind: 'vest',
        popText: `🥾 HUSTLE +${HUSTLE_MP} MP`,
        popColor: '#38bdf8',
      },
    ];
  }

  /** Jump to the front of next round's initiative (Captain's Log, Calendar Hijack). Latest claim wins. */
  public claimInitiative(managerId: ManagerId): void {
    this.initiativeClaims = [managerId, ...this.initiativeClaims.filter((id) => id !== managerId)];
  }

  private static readonly STATION_META: Record<
    StationKind,
    { label: string; icon: string; tradeoff: string; oncePerRound: boolean }
  > = {
    recruiter_call: { label: 'Recruiter Call', icon: '☕', tradeoff: 'One call per round: first to arrive gets it.', oncePerRound: true },
    captains_log: { label: "Captain's Log", icon: '🧭', tradeoff: 'No money now: tempo and foresight next round.', oncePerRound: true },
    stake_seat: { label: 'Stake Seat', icon: '🚁', tradeoff: 'Earns nothing: a bet on chopper timing.', oncePerRound: false },
    stage_demo: { label: 'Stage Demo', icon: '🎤', tradeoff: 'Small and safe.', oncePerRound: true },
    ai_demo: { label: 'AI Demo', icon: '🤖', tradeoff: 'Biggest payout, plants a hidden defect that can blow up.', oncePerRound: true },
    reassign: { label: 'Git Blame / Reassign', icon: '🔀', tradeoff: 'Raises your exposure: the target may retaliate.', oncePerRound: true },
    remote_hotfix: { label: 'Remote Hotfix', icon: '🖥️', tradeoff: 'Fixes from a distance for a small reward.', oncePerRound: true },
    double_shot: { label: 'Double Shot', icon: '☕', tradeoff: 'Spends an action to move further.', oncePerRound: false },
    harden: { label: 'Harden', icon: '🛡️', tradeoff: 'Helps the ship (and your rivals) as much as you.', oncePerRound: true },
    deep_fix: { label: 'Deep Fix', icon: '🛠', tradeoff: 'Deep down: the water slows the climb back out.', oncePerRound: true },
    run_pump: { label: 'Run Pump', icon: '💧', tradeoff: 'Good for everyone: only pays if you want the save.', oncePerRound: true },
    cargo_crates: { label: 'Loot Crates', icon: '🎁', tradeoff: 'A whole turn to get down and back.', oncePerRound: false },
  };

  /** Room whose crisis the Comms Room would push: your own home leak first, else the wettest leaking room. */
  private getReassignSource(managerId: ManagerId): RoomState | undefined {
    const leaking = this.getWorkingRooms().filter((r) => r.crisis && r.crisis.kind !== 'ai_demo_bomb');
    return (
      leaking.find((r) => r.ownerId === managerId) ??
      leaking.sort((a, b) => b.water - a.water)[0]
    );
  }

  private getReassignVictim(managerId: ManagerId): ManagerId | undefined {
    const m = this.managers[managerId];
    if (m && !m.isPlayer && m.grudge && this.player.status === 'active') return this.playerId;
    return this.pickTopRivalVictim(managerId);
  }

  /** Patched room the Platform would harden: the nearest one (your own ticking shortcut first). */
  private getHardenTarget(managerId: ManagerId): RoomState | undefined {
    const dist = this.getMoveCostMap(managerId, { fromRoomId: 'platform' });
    return this.getWorkingRooms()
      .filter((r) => r.patchState === 'patched')
      .sort(
        (a, b) =>
          (a.latentDefect?.authorId === managerId ? 0 : 1) - (b.latentDefect?.authorId === managerId ? 0 : 1) ||
          (dist[a.id] ?? 99) - (dist[b.id] ?? 99),
      )[0];
  }

  /**
   * Everything the HUD needs to draw a room's Station Action chip for a manager:
   * cost, whether it can be used now (walking there with current MP counts), who
   * already claimed it this round, and what it pays.
   */
  public getStationInfo(roomId: string, managerId: ManagerId = this.playerId): StationInfo | null {
    const room = this.getRoom(roomId);
    const m = this.managers[managerId];
    if (!room || !m) return null;
    const kind = room.stationKind;
    const meta = GameSimulation.STATION_META[kind];
    const onSite = m.roomId === room.id;
    const mpCost = onSite ? 0 : this.findShortestPath(managerId, room.id).mpCost;
    const claimedBy = meta.oncePerRound ? this.stationClaims[room.id] ?? null : null;
    const charBonus = (id: ManagerId, who: ManagerId, k: number) => (id === who ? k : 0);

    let blockedReason = '';
    let rewardText = '';
    let targetRoomId: string | undefined;

    if (kind === 'recruiter_call') {
      rewardText = `☕ Network badge tier & +$${175 + charBonus(managerId, 'brian', 60)}K`;
    } else if (kind === 'captains_log') {
      rewardText = "🧭 See next round's hidden leaks & act FIRST next round";
    } else if (kind === 'stake_seat') {
      rewardText = '🚁 Bid for the seat when the chopper lifts off (highest $TC wins)';
      if (m.seatStaked) blockedReason = 'Seat already staked';
      else if (!this.hasChopperCredentials(managerId)) blockedReason = 'Needs all 3 badges';
    } else if (kind === 'stage_demo') {
      rewardText = `✨ Hype badge tier & +$${120 + charBonus(managerId, 'brian', 45)}K`;
    } else if (kind === 'ai_demo') {
      rewardText = `🤖 Hype badge tier & +$${this.getAiDemoPayoutK(managerId)}K (plants a hidden defect)`;
      if (room.latentDefect) blockedReason = 'A demo is already live here';
      else if (room.water >= MAX_ROOM_WATER) blockedReason = 'Room is submerged';
    } else if (kind === 'reassign') {
      const src = this.getReassignSource(managerId);
      const victim = this.getReassignVictim(managerId);
      const dest = victim ? this.getManagerOwnedRooms(victim)[0] : undefined;
      targetRoomId = dest?.id;
      rewardText = dest
        ? `🔀 Push the ${src?.shortName ?? ''} leak into ${RIVAL_PROFILES[victim!].name}'s ${dest.shortName} & +$150K (you are Exposed 2 rounds)`
        : '🔀 Push a leak into a rival room';
      if (!src) blockedReason = 'No active leak to reassign';
      else if (!dest) blockedReason = 'No rival room to dump on';
    } else if (kind === 'remote_hotfix') {
      const tgt = this.getWorkingRooms()
        .filter((r) => r.deck === 2 && r.water > 0)
        .sort((a, b) => b.water - a.water)[0];
      targetRoomId = tgt?.id;
      rewardText = tgt ? `🖥️ -1🌊 in ${tgt.shortName} & +$100K` : '🖥️ -1🌊 in any Deck 2 room & +$100K';
      if (!tgt) blockedReason = 'Deck 2 is dry';
    } else if (kind === 'double_shot') {
      rewardText = `☕ +${DOUBLE_SHOT_MP} 🥾 right now`;
      if (m.doubleShotUsed) blockedReason = 'Already had a Double Shot this turn';
    } else if (kind === 'harden') {
      const tgt = this.getHardenTarget(managerId);
      targetRoomId = tgt?.id;
      rewardText = tgt
        ? `🛡️ Reinforce the patched ${tgt.shortName} & +$130K`
        : '🛡️ Upgrade a Patched room to Reinforced & +$130K';
      if (!tgt) blockedReason = 'No Patched room to harden';
    } else if (kind === 'deep_fix') {
      rewardText = `🛠 Gold Impact badge, -2🌊 here & +$${240 + charBonus(managerId, 'travis', 60)}K`;
      if (room.water >= MAX_ROOM_WATER) blockedReason = 'Engine room is submerged';
    } else if (kind === 'run_pump') {
      rewardText = '💧 -1🌊 in every Deck 1 room & +$70K';
      if (!this.getWorkingRooms().some((r) => r.deck === 1 && r.water > 0)) blockedReason = 'Deck 1 is dry';
    } else if (kind === 'cargo_crates') {
      rewardText = room.lootCrate ? '🎁 Crate waiting: walk in to take it' : '🎁 Next crate arrives on an even round';
      blockedReason = 'Walk in to collect';
    }

    if (!blockedReason && claimedBy) {
      blockedReason = `Claimed by ${RIVAL_PROFILES[claimedBy].name} this round`;
    }
    // `legal`: the rules allow it this round. Whether the manager can get there and pay is separate.
    const legal = !blockedReason;
    if (!blockedReason && m.ap < 1) blockedReason = 'Needs 1⚡';
    if (!blockedReason && !onSite && mpCost > m.mp) {
      blockedReason = mpCost >= 99 ? 'Cut off' : `Needs ${mpCost} 🥾 (you have ${m.mp})`;
    }

    return {
      roomId: room.id,
      kind,
      label: meta.label,
      icon: meta.icon,
      apCost: kind === 'cargo_crates' ? 0 : 1,
      mpCost,
      onSite,
      legal,
      available: !blockedReason && m.status === 'active',
      blockedReason,
      claimedBy,
      rewardText,
      tradeoff: meta.tradeoff,
      targetRoomId,
    };
  }

  public getAiDemoPayoutK(managerId: ManagerId): number {
    const room = this.getRoom('lounge');
    const base = 280 + (managerId === 'brian' ? 55 : 0);
    if (managerId !== this.playerId) return base + this.getRoomSystemBonusK(room, 'hype');
    return 280 + this.computeHypeExtraK(false, room);
  }

  /** Player entry point: use the Station Action of `roomId` (walking there first if MP allows). */
  public useRoomStation(roomId: string): SimAnimEvent[] {
    if (!this.isPlayerTurn) return [];
    return this.executeStation(this.playerId, roomId);
  }

  /** Shared by the player and rivals. Every station costs 1 AP and needs the manager on site. */
  public executeStation(managerId: ManagerId, roomId: string): SimAnimEvent[] {
    const info = this.getStationInfo(roomId, managerId);
    const m = this.managers[managerId];
    const room = this.getRoom(roomId);
    if (!info || !m || !room || !info.available) return [];
    if (managerId === this.playerId && !this.isPlayerTurn) return [];

    const events = this.approachForAction(managerId, roomId);
    if (m.roomId !== roomId) return events;

    const kind = info.kind;
    // Double Shot is a pure MP conversion (like Hustle), so it stays undoable.
    if (kind === 'double_shot') this.recordUndoPoint(managerId);
    else this.commitPlayerAction(managerId);

    m.ap -= 1;
    this.noteUsage(managerId, `station:${kind}`);
    if (GameSimulation.STATION_META[kind].oncePerRound) this.stationClaims[room.id] = managerId;

    let popText = '';
    let popColor = '#38bdf8';
    let fxDeck = m.deck;
    let fxX = m.x;
    let stamp = false;
    const tierText = (tier: 0 | 1 | 2, badge: string) =>
      tier === 1 ? ` & ★${badge}` : tier === 2 ? ` & ★★GOLD ${badge}` : '';

    if (kind === 'recruiter_call') {
      m.recruiterCalledThisSprint = true;
      const tier = this.advanceBadgeTier(managerId, 'network');
      const cash = this.addBaseOffer(managerId, 175 + (managerId === 'brian' ? 60 : 0)) + (tier === 2 ? 120 : 0);
      if (managerId === this.playerId && this.playerPerks.has('lounge_black_card') && !m.loungeFreeUsed) {
        m.loungeFreeUsed = true;
        m.ap += 1;
      }
      stamp = tier > 0;
      popText = `☕ RECRUITER CALL +$${cash}K${tierText(tier, 'NETWORK')}!`;
    } else if (kind === 'captains_log') {
      this.claimInitiative(managerId);
      if (!this.captainsLogSeenBy.includes(managerId)) this.captainsLogSeenBy.push(managerId);
      popText = "🧭 CAPTAIN'S LOG: FIRST NEXT ROUND!";
      popColor = '#fde047';
    } else if (kind === 'stake_seat') {
      m.seatStaked = true;
      popText = '🚁 SEAT STAKED!';
      popColor = '#4ade80';
    } else if (kind === 'stage_demo') {
      const tier = this.advanceBadgeTier(managerId, 'hype');
      const cash = this.addBaseOffer(managerId, 120 + (managerId === 'brian' ? 45 : 0)) + (tier === 2 ? 120 : 0);
      stamp = tier > 0;
      popText = `🎤 STAGE DEMO +$${cash}K${tierText(tier, 'HYPE')}!`;
      popColor = '#fde047';
    } else if (kind === 'ai_demo') {
      const payout = this.getAiDemoPayoutK(managerId);
      const fuse = this.mutator.id === 'hackathon_friday' ? 1 : 2;
      if (room.water > 0) this.addRoomWater(room.id, -1);
      this.plantDisguisedAiShortcut(room, managerId, fuse);
      m.stats.aiDemos++;
      const tier = this.advanceBadgeTier(managerId, 'hype');
      const cash = this.addBaseOffer(managerId, payout) + (tier === 2 ? 120 : 0);
      if (managerId === this.playerId) m.embargoActive = false;
      stamp = tier > 0;
      popText = `🤖 AI DEMO +$${cash}K${tierText(tier, 'HYPE')}!`;
      popColor = '#fde047';
    } else if (kind === 'reassign') {
      const src = this.getReassignSource(managerId)!;
      const victim = this.getReassignVictim(managerId)!;
      const dest = this.getManagerOwnedRooms(victim)[0];
      const movedCrisis = src.crisis;
      src.crisis = null;
      if (src.water > 0) this.addRoomWater(src.id, -1);
      this.addRoomWater(dest.id, 1, managerId);
      if (movedCrisis && !dest.crisis) dest.crisis = { ...movedCrisis, ownerId: managerId };
      m.exposedTurns = 2;
      m.stats.ticketsReassigned++;
      const cash = this.addBaseOffer(managerId, 150 + (managerId === 'michael' ? 45 : 0));
      fxDeck = dest.deck;
      fxX = dest.x + dest.width * 0.5;
      popText = `🔀 REASSIGNED TO ${RIVAL_PROFILES[victim].name.toUpperCase()} +$${cash}K!`;
      popColor = '#e879f9';
    } else if (kind === 'remote_hotfix') {
      const tgt = this.getRoom(info.targetRoomId!)!;
      this.addRoomWater(tgt.id, -1);
      m.stats.bails++;
      const cash = this.addBaseOffer(managerId, 100);
      fxDeck = tgt.deck;
      fxX = tgt.x + tgt.width * 0.5;
      popText = `🖥️ REMOTE HOTFIX -1🌊 +$${cash}K`;
      popColor = '#34d399';
    } else if (kind === 'double_shot') {
      m.doubleShotUsed = true;
      m.mp += DOUBLE_SHOT_MP;
      popText = `☕ DOUBLE SHOT +${DOUBLE_SHOT_MP} MP!`;
    } else if (kind === 'harden') {
      const tgt = this.getRoom(info.targetRoomId!)!;
      const linter = this.markRoomReinforced(tgt, managerId);
      m.stats.realFixes++;
      const cash = this.addBaseOffer(managerId, 130) + linter;
      fxDeck = tgt.deck;
      fxX = tgt.x + tgt.width * 0.5;
      popText = `🛡️ HARDENED ${tgt.shortName.toUpperCase()} +$${cash}K`;
      popColor = '#34d399';
    } else if (kind === 'deep_fix') {
      const linter = this.markRoomReinforced(room, managerId);
      this.addRoomWater(room.id, -2);
      m.stats.realFixes++;
      let tier = this.advanceBadgeTier(managerId, 'impact');
      let goldCash = tier === 2 ? 120 : 0;
      if (tier === 1) {
        tier = this.advanceBadgeTier(managerId, 'impact');
        goldCash += tier === 2 ? 120 : 0;
      }
      const cash = this.addBaseOffer(managerId, 240 + (managerId === 'travis' ? 60 : 0)) + goldCash + linter;
      stamp = true;
      popText = `🛠 DEEP FIX +$${cash}K & ★★GOLD IMPACT!`;
      popColor = '#34d399';
    } else if (kind === 'run_pump') {
      for (const r of this.getWorkingRooms().filter((x) => x.deck === 1 && x.water > 0)) {
        this.addRoomWater(r.id, -1);
      }
      m.stats.bails++;
      const cash = this.addBaseOffer(managerId, 70);
      popText = `💧 PUMP RUNNING: DECK 1 -1🌊 +$${cash}K`;
      popColor = '#34d399';
    }

    events.push({
      type: 'action_fx',
      actorId: managerId,
      deck: fxDeck,
      x: fxX,
      fxKind: 'station',
      popText: m.isPlayer ? popText : `${m.name}: ${popText}`,
      popColor,
      rewardChip: m.isPlayer && /\+\$/.test(popText) ? { kind: stamp ? 'stamp' : 'cash', label: popText } : undefined,
    });
    // Pure MP conversions and staking a seat are not "work": no combo or Sprint Goal credit.
    if (kind !== 'double_shot' && kind !== 'stake_seat') {
      events.push(
        ...this.applyActionBonuses(managerId, GameSimulation.STATION_CATEGORY[kind], {
          kind: 'station',
          roomId: room.id,
        }),
      );
    }
    return events;
  }

  // ==================== INTERACTIVE ROOM DILEMMA ACTIONS (RIGHT WAY vs AI SHORTCUT vs GIT BLAME) ====================

  /**
   * The three-way leak choice (Fix it Right / AI Patch / Git Blame). All three are
   * ON-SITE and cost 1 AP. `can*` is true when the player is standing in the room, or
   * can walk there with the MP they have (the execute* methods walk first).
   * `legal*` ignores MP/AP so the HUD can show "Needs 6 MP (you have 4) · Hustle?".
   */
  public getDirectRoomDilemmaOptions(roomId: string): {
    apCost: number;
    mpCost: number;
    onSite: boolean;
    reachable: boolean;
    hustlesNeeded: number;
    canPrincipledFix: boolean;
    legalPrincipledFix: boolean;
    principledRewardK: number;
    canAiShortcut: boolean;
    legalAiShortcut: boolean;
    shortcutRewardK: number;
    canGitBlame: boolean;
    legalGitBlame: boolean;
    canWalk: boolean;
  } {
    const none = {
      apCost: 99,
      mpCost: 99,
      onSite: false,
      reachable: false,
      hustlesNeeded: 99,
      canPrincipledFix: false,
      legalPrincipledFix: false,
      principledRewardK: 0,
      canAiShortcut: false,
      legalAiShortcut: false,
      shortcutRewardK: 0,
      canGitBlame: false,
      legalGitBlame: false,
      canWalk: false,
    };
    const p = this.player;
    const room = this.rooms.find((r) => r.id === roomId);
    if (!p || !room || p.status !== 'active' || room.deck >= this.maxDeck) return none;

    const onSite = p.roomId === room.id;
    const path = this.findShortestPath(this.playerId, room.id);
    if (!path.reachable || path.blocked) return none;

    const apCost = 1;
    const mpCost = onSite ? 0 : path.mpCost;
    const reachable = mpCost <= p.mp;
    const hasAp = p.ap >= apCost && reachable;
    const isRivalRoom = Boolean(room.ownerId && room.ownerId !== this.playerId);

    const linterBonus =
      room.patchState !== 'reinforced' && this.playerPerks.has('strict_linter_ci') ? 115 : 0;
    const principledRewardK =
      145 + this.computeFixExtraK(isRivalRoom, false, room) + linterBonus;
    const shortcutRewardK = 285 + this.computeHypeExtraK(false, room);

    const hasIssueOrUnreinforced =
      room.crisis !== null ||
      room.forecastCrisis !== null ||
      room.water > 0 ||
      room.patchState !== 'reinforced';

    const legalPrincipledFix = hasIssueOrUnreinforced;
    const legalAiShortcut =
      !room.latentDefect &&
      (room.crisis !== null || room.forecastCrisis !== null || room.water > 0 || room.patchState === 'none');
    const legalGitBlame =
      (room.patchState === 'patched' && room.patchedBy !== this.playerId) ||
      Boolean(room.crisis?.kind === 'ai_demo_bomb');
    const canWalk = !onSite && path.segments.length > 0 && path.segments[0].mpCost <= p.mp;

    return {
      apCost,
      mpCost,
      onSite,
      reachable,
      hustlesNeeded: this.getMoveAffordability(this.playerId, mpCost, apCost).hustlesNeeded,
      canPrincipledFix: hasAp && legalPrincipledFix,
      legalPrincipledFix,
      principledRewardK,
      canAiShortcut: hasAp && legalAiShortcut,
      legalAiShortcut,
      shortcutRewardK,
      canGitBlame: hasAp && legalGitBlame,
      legalGitBlame,
      canWalk,
    };
  }

  public executeDirectPrincipledFix(roomId: string): SimAnimEvent[] {
    if (!this.isPlayerTurn) return [];
    const opts = this.getDirectRoomDilemmaOptions(roomId);
    if (!opts.canPrincipledFix) return [];
    const pid = this.playerId;
    const p = this.player;
    const room = this.rooms.find((r) => r.id === roomId)!;

    const events = this.approachForAction(pid, room.id);
    if (p.roomId !== room.id) return events;
    this.commitPlayerAction(pid);
    p.ap -= opts.apCost;

    const linterGain = this.markRoomReinforced(room, pid);
    this.addRoomWater(room.id, pid === 'travis' ? -2 : -1);
    p.stats.realFixes++;
    const tier = this.advanceBadgeTier(pid, 'impact');
    const gained =
      this.addBaseOffer(pid, opts.principledRewardK - linterGain) +
      linterGain +
      (tier === 2 ? 120 : 0);
    const crateBit = this.collectRoomCrateIfPresent(pid, room);

    events.push({
      type: 'action_fx',
      actorId: pid,
      deck: p.deck,
      x: p.x,
      fxKind: 'fix',
      popText: `🛡️ REINFORCED +$${gained}K${crateBit}!`,
      popColor: '#34d399',
      rewardChip: { kind: tier > 0 ? 'stamp' : 'cash', label: `🛡️ +$${gained}K` },
    });
    this.noteUsage(pid, 'leak:fix_it_right');
    events.push(...this.applyActionBonuses(pid, 'fix', { kind: 'fix', roomId: room.id }));
    return events;
  }

  public executeDirectAiShortcut(roomId: string): SimAnimEvent[] {
    if (!this.isPlayerTurn) return [];
    const opts = this.getDirectRoomDilemmaOptions(roomId);
    if (!opts.canAiShortcut) return [];
    const pid = this.playerId;
    const p = this.player;
    const room = this.rooms.find((r) => r.id === roomId)!;

    const events = this.approachForAction(pid, room.id);
    if (p.roomId !== room.id) return events;
    this.commitPlayerAction(pid);
    p.ap -= opts.apCost;

    const fuse = this.mutator.id === 'hackathon_friday' ? 1 : 2;
    if (room.water > 0) this.addRoomWater(room.id, -1);
    this.plantDisguisedAiShortcut(room, pid, fuse);
    p.stats.aiDemos++;
    const tier = this.advanceBadgeTier(pid, 'hype');
    const gained = this.addBaseOffer(pid, opts.shortcutRewardK) + (tier === 2 ? 120 : 0);
    const crateBit = this.collectRoomCrateIfPresent(pid, room);

    events.push({
      type: 'action_fx',
      actorId: pid,
      deck: p.deck,
      x: p.x,
      fxKind: 'grift',
      popText: `🤫 AI SHORTCUT +$${gained}K${crateBit}!`,
      popColor: '#fde047',
      rewardChip: { kind: tier > 0 ? 'stamp' : 'cash', label: `🤫 +$${gained}K` },
    });
    this.noteUsage(pid, 'leak:ai_patch');
    events.push(...this.applyActionBonuses(pid, 'hype', null));
    return events;
  }

  public executeDirectGitBlame(roomId: string): SimAnimEvent[] {
    if (!this.isPlayerTurn) return [];
    const opts = this.getDirectRoomDilemmaOptions(roomId);
    if (!opts.canGitBlame) return [];
    const pid = this.playerId;
    const p = this.player;
    const room = this.rooms.find((r) => r.id === roomId)!;

    const events = this.approachForAction(pid, room.id);
    if (p.roomId !== room.id) return events;
    this.commitPlayerAction(pid);
    p.ap -= opts.apCost;

    const defect = room.latentDefect;
    const hadShortcut = Boolean(defect && defect.authorId !== pid);
    const linterGain = this.markRoomReinforced(room, pid);
    const tier = this.advanceBadgeTier(pid, 'network');
    let gained = 0;
    let popText = '';

    if (hadShortcut && defect) {
      const culprit = this.resolveGitBlameAuthor(defect.authorId);
      p.stats.whistleblows++;
      this.shortcutsCaughtByPlayer++;
      if (this.managers[culprit]?.status === 'active') {
        this.managers[culprit].exposedTurns = 2;
        this.addBaseOffer(culprit, -220);
      }
      gained =
        this.addBaseOffer(pid, 300 + this.computeNetExtraK(false, culprit, room)) +
        linterGain +
        (tier === 2 ? 120 : 0);
      popText = `🚨 CAUGHT ${RIVAL_PROFILES[culprit].name.toUpperCase()} SLOP! +$${gained}K!`;
    } else {
      gained =
        this.addBaseOffer(pid, 170 + this.computeNetExtraK(false, room.ownerId, room)) +
        linterGain +
        (tier === 2 ? 120 : 0);
      popText = `✅ VERIFIED CLEAN! 🛡️ +$${gained}K`;
    }

    const crateBit = this.collectRoomCrateIfPresent(pid, room);
    events.push({
      type: 'action_fx',
      actorId: pid,
      deck: p.deck,
      x: p.x,
      fxKind: 'whistleblow',
      popText: `${popText}${crateBit}`,
      popColor: '#38bdf8',
      rewardChip: { kind: 'stamp', label: `🔍 +$${gained}K` },
    });
    this.noteUsage(pid, 'leak:git_blame');
    events.push(...this.applyActionBonuses(pid, 'network', null));
    return events;
  }

  public pledgeStayAndSaveShip(): SimAnimEvent[] {
    if (!this.isPlayerTurn) return [];
    if (this.finalStandTurnsLeft > 0) return [];
    this.commitPlayerAction(this.playerId);
    this.helicopter.phase = 'exhausted';
    this.finalStandTurnsLeft = 2;
    for (const id of this.activeManagerIds) {
      if (id !== this.playerId && this.managers[id].status === 'active') {
        this.managers[id].status = 'escaped';
        this.managers[id].compEarnedK = this.calculateLiveCompBreakdown(id, 2).totalCompK;
        this.escapedOrder.push(id);
      }
    }
    return [
      {
        type: 'action_fx',
        actorId: this.playerId,
        deck: this.player.deck,
        x: this.player.x,
        fxKind: 'fix',
        popText: `⚓ FINAL STAND: SAVE THE SHIP (2T)!`,
        popColor: '#34d399',
      },
    ];
  }

  public executeCpuGadgetIfReady(rivalId: ManagerId): SimAnimEvent[] {
    const m = this.managers[rivalId];
    if (!m || m.status !== 'active' || m.gadgetChargesLeft <= 0) return [];

    if (m.gadgetId === 'bilge_vacuum' && this.getManagerMaxWater(rivalId) >= 3) {
      m.gadgetChargesLeft = 0;
      const rm = this.getManagerOwnedRooms(rivalId)[0];
      if (rm) {
        this.addRoomWater(rm.id, -2);
        return [
          {
            type: 'action_fx',
            actorId: rivalId,
            deck: rm.deck,
            x: rm.x + rm.width * 0.5,
            fxKind: 'fix',
            popText: `🧯 ${m.name}: VACUUM -2🌊!`,
            popColor: '#34d399',
          },
        ];
      }
    } else if (m.gadgetId === 'poach_hook' && this.sprint >= 3) {
      const leader = this.getTopLeaderId();
      if (leader !== rivalId) {
        m.gadgetChargesLeft = 0;
        this.addBaseOffer(leader, -110);
        this.addBaseOffer(rivalId, 110);
        return [
          {
            type: 'action_fx',
            actorId: rivalId,
            deck: m.deck,
            x: m.x,
            fxKind: 'sabotage',
            popText: `🪝 ${m.name} POACHED $110K!`,
            popColor: '#fde047',
          },
        ];
      }
    } else if (
      m.gadgetId === 'vip_pass' &&
      this.helicopter.phase === 'hovering' &&
      this.canManagerBoardChopper(m) &&
      m.roomId !== 'helipad'
    ) {
      m.gadgetChargesLeft = 0;
      return this.teleportManager(rivalId, 'helipad');
    } else if (m.gadgetId === 'viral_embargo' && this.sprint >= 3) {
      m.gadgetChargesLeft = 0;
      this.addBaseOffer(rivalId, 130);
      return [
        {
          type: 'action_fx',
          actorId: rivalId,
          deck: m.deck,
          x: m.x,
          fxKind: 'grift',
          popText: `📣 ${m.name} EMBARGO +$130K!`,
          popColor: '#fde047',
        },
      ];
    }
    return [];
  }

  public executeRivalRoomAction(
    rivalId: ManagerId,
    targetRoomId: string,
    kind:
      | 'fix_room'
      | 'ai_shortcut_room'
      | 'demo_room'
      | 'lounge_call'
      | 'audit_demo'
      | 'flush_grate'
      | 'reorg_crisis',
  ): SimAnimEvent[] {
    const m = this.managers[rivalId];
    const room = this.rooms.find((r) => r.id === targetRoomId);
    if (!m || m.status !== 'active' || !room || m.ap < 1) return [];
    if (kind === 'lounge_call') return this.executeStation(rivalId, 'recruiter_lounge');
    if (room.deck >= this.maxDeck) return [];

    // Every room action is ON-SITE: walk in first if the rival still has the MP for it.
    const moveEvents = this.approachForAction(rivalId, room.id);
    if (m.roomId !== room.id) return moveEvents;

    const onSiteBonus = this.getOnSiteTurfBonusK(room, rivalId);
    m.ap -= 1;

    const gearExtra =
      onSiteBonus +
      (m.cpuPerkId === 'servant_leadership' && kind === 'fix_room' ? 65 : 0) +
      (m.cpuPerkId === 'raci_ninja' && (kind === 'flush_grate' || kind === 'reorg_crisis') ? 70 : 0);

    let popText = '';
    let popColor = '#cbd5e1';
    let fxKind: 'fix' | 'grift' | 'sabotage' | 'whistleblow' | 'splash' = 'fix';

    if (kind === 'fix_room') {
      room.crisis = null;
      room.forecastCrisis = null;
      room.latentDefect = null;
      if (m.agenda === 'turnaround_loyalist' && room.patchState === 'patched') {
        this.markRoomReinforced(room, rivalId);
      } else if (room.patchState !== 'reinforced') {
        room.patchState = 'patched';
        room.patchedBy = rivalId;
      }
      this.addRoomWater(room.id, rivalId === 'travis' ? -2 : -1);
      m.stats.realFixes++;
      const tier = this.advanceBadgeTier(rivalId, 'impact');
      const cash =
        this.addBaseOffer(
          rivalId,
          155 +
            gearExtra +
            this.getRoomSystemBonusK(room, 'fix') +
            (rivalId === 'justin' ? 65 : rivalId === 'travis' ? 60 : 0),
        ) + (tier === 2 ? 120 : 0);
      popText = `✅ PATCHED +$${cash}K`;
      popColor = '#4ade80';
    } else if (kind === 'ai_shortcut_room' || kind === 'demo_room') {
      const fuse = this.mutator.id === 'hackathon_friday' ? 1 : 2;
      if (room.water > 0) this.addRoomWater(room.id, -1);
      this.plantDisguisedAiShortcut(room, rivalId, fuse);
      if (room.ownerId === this.playerId && this.playerPerks.has('incident_airpods')) {
        this.addBaseOffer(this.playerId, 90);
      }
      m.stats.aiDemos++;
      const tier = this.advanceBadgeTier(rivalId, 'hype');
      const cash =
        this.addBaseOffer(
          rivalId,
          255 + onSiteBonus + this.getRoomSystemBonusK(room, 'hype') + (rivalId === 'brian' ? 55 : 0),
        ) + (tier === 2 ? 120 : 0);
      fxKind = 'grift';
      popText = `✅ PATCHED +$${cash}K`;
      popColor = '#fde047';
    } else if (kind === 'audit_demo') {
      const defect = room.latentDefect;
      if (defect && defect.authorId !== rivalId) {
        const culprit = this.resolveGitBlameAuthor(defect.authorId);
        if (this.managers[culprit]?.status === 'active') {
          this.managers[culprit].exposedTurns = 2;
          this.addBaseOffer(culprit, -220);
        }
        this.markRoomReinforced(room, rivalId);
        if (this.playerPerks.has('thought_leader_podcast') && this.player.status === 'active') {
          this.addBaseOffer(this.playerId, 110);
        }
        const tier = this.advanceBadgeTier(rivalId, 'network');
        const cash =
          this.addBaseOffer(rivalId, 265 + this.getRoomSystemBonusK(room, 'network')) +
          (tier === 2 ? 120 : 0);
        fxKind = 'whistleblow';
        popText = `🚨 GIT BLAME +$${cash}K`;
        popColor = '#38bdf8';
      } else {
        if (room.patchState === 'patched') {
          this.markRoomReinforced(room, rivalId);
        }
        const tier = this.advanceBadgeTier(rivalId, 'network');
        const cash =
          this.addBaseOffer(rivalId, 175 + this.getRoomSystemBonusK(room, 'network')) +
          (tier === 2 ? 120 : 0);
        fxKind = 'whistleblow';
        popText = `🔍 VERIFIED +$${cash}K`;
        popColor = '#38bdf8';
      }
    } else if (kind === 'flush_grate') {
      const lower = this.getRoomBelow(room);
      const amt = Math.min(room.water, 2);
      this.addRoomWater(room.id, -amt);
      if (lower) this.addRoomWater(lower.id, amt, rivalId);
      const cash = this.addBaseOffer(
        rivalId,
        (rivalId === 'michael' ? 195 : 155) + gearExtra + this.getRoomSystemBonusK(room, 'sabotage'),
      );
      fxKind = 'splash';
      popText = `▼ +$${cash}K`;
      popColor = '#e879f9';
    } else if (kind === 'reorg_crisis') {
      const victim =
        m.grudge && this.player.status === 'active'
          ? this.playerId
          : this.pickTopRivalVictim(rivalId);
      const dest = victim ? this.getManagerOwnedRooms(victim)[0] : undefined;
      room.crisis = null;
      if (room.water > 0) this.addRoomWater(room.id, -1);
      if (dest) {
        this.addRoomWater(dest.id, 1, rivalId);
        if (!dest.crisis) {
          this.setRoomCrisis(dest.id, 'sev1_leak', rivalId);
        }
      }
      const cash = this.addBaseOffer(
        rivalId,
        (rivalId === 'michael' ? 200 : 160) + gearExtra + this.getRoomSystemBonusK(room, 'sabotage'),
      );
      fxKind = 'sabotage';
      popText = `🔀 +$${cash}K`;
      popColor = '#e879f9';
    }

    const category =
      kind === 'fix_room'
        ? 'fix'
        : kind === 'ai_shortcut_room' || kind === 'demo_room'
          ? 'hype'
          : kind === 'audit_demo'
            ? 'network'
            : 'sabotage';
    return [
      ...moveEvents,
      {
        type: 'action_fx',
        actorId: rivalId,
        deck: m.deck,
        x: m.x,
        fxKind,
        popText,
        popColor,
      },
      ...this.applyActionBonuses(
        rivalId,
        category,
        kind === 'fix_room' ? { kind: 'fix', roomId: room.id } : null,
      ),
    ];
  }

  public triggerAllHandsShutter(
    managerId: ManagerId,
    col: ShipCol,
    betweenDeckLow: number,
  ): SimAnimEvent[] {
    const m = this.managers[managerId];
    if (!m || m.status !== 'active' || m.allHandsCharges <= 0) return [];
    const clampedLow = clampLadderLowDeck(col, betweenDeckLow);
    if (clampedLow === null || this.isLadderLocked(col, clampedLow)) return [];

    this.commitPlayerAction(managerId);
    m.allHandsCharges -= 1;
    m.stats.shuttersPulled++;
    this.shutters.push({
      col,
      betweenDeckLow: clampedLow,
      turnsLeft: 2,
      pulledBy: managerId,
    });

    return [
      {
        type: 'action_fx',
        actorId: managerId,
        deck: clampedLow + 1,
        x: STAIR_COLS[col],
        fxKind: 'shutter',
        popText: '🔒 STAIRS LOCKED',
        popColor: '#f87171',
      },
    ];
  }

  // ==================== TURN ENGINE: INITIATIVE, DEDICATED TURNS & SHIP PHASE ====================

  /**
   * Initiative for the current round.
   *  - Claims (Captain's Log, Calendar Hijack) go first, most recent claim in front.
   *  - Everyone else: lowest live $TC acts first (the trailing manager gets first pick).
   *  - Ties rotate through seat order each round.
   *  - Round 1 has no earnings to compare, so it is pure seat order (the player opens).
   */
  public computeInitiative(): ManagerId[] {
    const active = this.activeManagerIds.filter((id) => this.managers[id].status === 'active');
    const n = this.activeManagerIds.length;
    const offset = (this.sprint - 1) % Math.max(1, n);
    const seatRank = (id: ManagerId) => (this.activeManagerIds.indexOf(id) - offset + n) % n;
    const tc = (id: ManagerId) => this.calculateLiveCompBreakdown(id).totalCompK;

    const claimed = this.initiativeClaims.filter((id) => active.includes(id));
    const rest = active.filter((id) => !claimed.includes(id));
    rest.sort((a, b) => (this.sprint <= 1 ? 0 : tc(a) - tc(b)) || seatRank(a) - seatRank(b));
    return [...claimed, ...rest];
  }

  /**
   * Projected order for NEXT round from today's standings (shown faintly under the
   * initiative ribbon). It can still change as $TC moves during the round.
   */
  public previewNextRoundOrder(): ManagerId[] {
    const saved = this.sprint;
    this.sprint = saved + 1;
    const order = this.computeInitiative();
    this.sprint = saved;
    return order;
  }

  /** Refresh a manager's MP/AP and per-turn flags at the start of their own turn. */
  private beginTurn(id: ManagerId): void {
    const m = this.managers[id];
    if (!m) return;
    m.maxMp = MP_PER_TURN + (m.elite ? 1 : 0);
    m.maxAp = AP_PER_TURN;
    m.mp = m.maxMp;
    m.ap = m.maxAp;
    m.firePoleActive = false;
    m.skeletonKeyActive = false;
    m.doubleShotUsed = false;
    m.turnCategories = [];
    // A crate that landed at their feet is theirs.
    const here = this.getRoom(m.roomId);
    if (here?.lootCrate) this.collectRoomCrateIfPresent(id, here);
    if (id === this.playerId) {
      this.rivalTelegraphs = RivalAIController.computeTelegraphs(this);
      this.lockSprintUndoBaseline();
    }
  }

  /** Run one rival's whole turn: fresh intent, step-by-step moves and actions, one log line. */
  private runRivalTurn(id: ManagerId): SimAnimEvent[] {
    const m = this.managers[id];
    if (!m || m.status !== 'active') return [];
    this.beginTurn(id);
    if (!this.rivalAutoplayEnabled) return [];

    const announced = this.rivalTelegraphs[id];
    const res = RivalAIController.executeTurn(this, id, announced);
    const events: SimAnimEvent[] = [
      {
        type: 'turn_start',
        managerId: id,
        round: this.sprint,
        isPlayer: false,
        intentLabel: res.intentLabel,
        rerouted: res.rerouted,
      },
      ...res.events,
      { type: 'turn_end', managerId: id, round: this.sprint, logText: res.logText },
    ];
    if (res.logText) {
      this.turnLog.unshift({ id: this.nextEntityId++, round: this.sprint, managerId: id, text: res.logText });
      if (this.turnLog.length > 12) this.turnLog.pop();
    }
    return events;
  }

  /**
   * Advance from `activeTurnIdx` through rival turns until it is the player's turn
   * (or the round's turn order is exhausted). Returns true when the player is up.
   */
  private runTurnsUntilPlayer(events: SimAnimEvent[] = []): boolean {
    while (this.activeTurnIdx < this.turnOrder.length) {
      const id = this.turnOrder[this.activeTurnIdx];
      const m = this.managers[id];
      if (m && m.status === 'active') {
        if (id === this.playerId) {
          this.phase = 'manager_turn';
          this.beginTurn(id);
          events.push({ type: 'turn_start', managerId: id, round: this.sprint, isPlayer: true });
          return true;
        }
        events.push(...this.runRivalTurn(id));
        if (this.outcome !== 'ongoing') return false;
      }
      this.activeTurnIdx++;
    }
    return false;
  }

  /** Ship Phase: the chopper resolves, then leaks tick and water spills down the hatches. */
  private runShipPhase(events: SimAnimEvent[]): void {
    this.phase = 'ship_phase';
    events.push({ type: 'ship_phase_start', round: this.sprint });

    events.push(...this.stepScheduledHelicopterTurn());
    if (this.outcome !== 'ongoing') return;

    events.push(...this.stepCrisesAndHydraulicsTurn());
    this.checkEndConditions();
  }

  /** Start the next round: world upkeep, new initiative order, then rivals who act before the player. */
  private startRound(events: SimAnimEvent[]): void {
    this.beginNextSprint();
    this.turnOrder = this.computeInitiative();
    this.initiativeClaims = [];
    this.activeTurnIdx = 0;
    this.phase = 'manager_turn';
    this.rivalTelegraphs = RivalAIController.computeTelegraphs(this);
    events.push({ type: 'round_start', round: this.sprint, turnOrder: [...this.turnOrder] });
  }

  /**
   * End the player's turn. Runs, in order and with one event stream:
   * every rival still to act this round -> the Ship Phase -> the next round's
   * rivals who act before the player -> stops at the player's next turn.
   */
  public endPlayerTurn(): SimAnimEvent[] {
    if (this.outcome !== 'ongoing') return [];
    const events: SimAnimEvent[] = [];
    this.undoStack = [];

    if (this.activeManagerId === this.playerId) {
      events.push({ type: 'turn_end', managerId: this.playerId, round: this.sprint });
      this.activeTurnIdx++;
    }

    // Safety bound: a round always ends in a ship phase, so this terminates quickly.
    for (let guard = 0; guard < 40 && this.outcome === 'ongoing'; guard++) {
      if (this.runTurnsUntilPlayer(events)) return events;
      if (this.outcome !== 'ongoing') break;

      this.runShipPhase(events);
      if (this.outcome !== 'ongoing') break;

      this.startRound(events);
      if (this.player.status !== 'active') break;
    }

    if (this.outcome !== 'ongoing') this.phase = 'game_over';
    return events;
  }

  /** Two-rounds-out leaks. Only readers of the Captain's Log can see them. */
  private rollDeepForecasts(): void {
    const candidates = this.getWorkingRooms().filter((r) => !r.forecastCrisis && !r.deepForecast);
    const count = Math.min(candidates.length, this.getLeaksPerRound());
    const pool = [...candidates];
    for (let i = 0; i < count && pool.length > 0; i++) {
      const idx = Math.floor(this.rng.next() * pool.length);
      pool.splice(idx, 1)[0].deepForecast = 'sev1_leak';
    }
  }

  /** New leaks forecast each round, scaled for 9 floodable rooms. */
  public getLeaksPerRound(): number {
    const base = this.sprint >= 7 ? 4 : this.sprint >= 4 ? 3 : 2;
    return base + (this.mutator.id === 'rto_storm' ? 1 : 0);
  }

  /** Units of sea water the hull takes on in each Ship Phase, independent of leaks. */
  public getRisingTidePerRound(): number {
    if (this.sprint < 2) return 0;
    return this.sprint >= 9 ? 4 : this.sprint >= 6 ? 3 : this.sprint >= 4 ? 2 : 1;
  }

  /**
   * The sea comes in from the bottom: each unit lands in a random room on the lowest
   * deck that still has air, so Deck 1 drowns first and the map tightens upward.
   */
  private stepRisingTide(): Array<{ roomId: string; deck: number; x: number; deltaWater: number }> {
    const ticks: Array<{ roomId: string; deck: number; x: number; deltaWater: number }> = [];
    for (let i = 0; i < this.getRisingTidePerRound(); i++) {
      for (let deck = 1; deck < this.maxDeck; deck++) {
        const open = this.getWorkingRooms().filter((r) => r.deck === deck && r.water < MAX_ROOM_WATER);
        if (open.length === 0) continue;
        const room = this.rng.pick(open);
        this.addRoomWater(room.id, 1);
        ticks.push({ roomId: room.id, deck: room.deck, x: room.x + room.width * 0.32, deltaWater: 1 });
        break;
      }
    }
    return ticks;
  }

  /** Leak forecasts a manager can see: next round's are public, round-after only via the Captain's Log. */
  public getVisibleForecasts(managerId: ManagerId = this.playerId): Array<{ roomId: string; roundsAway: 1 | 2 }> {
    const out: Array<{ roomId: string; roundsAway: 1 | 2 }> = [];
    const seesDeep = this.captainsLogSeenBy.includes(managerId);
    for (const r of this.getWorkingRooms()) {
      if (r.forecastCrisis) out.push({ roomId: r.id, roundsAway: 1 });
      if (seesDeep && r.deepForecast) out.push({ roomId: r.id, roundsAway: 2 });
    }
    return out;
  }

  private stepCrisesAndHydraulicsTurn(): SimAnimEvent[] {
    const events: SimAnimEvent[] = [];
    const working = this.getWorkingRooms();
    const leakTicks: Array<{ roomId: string; deck: number; x: number; deltaWater: number }> = [];

    if (this.pauseLeaksNextTurn) {
      this.pauseLeaksNextTurn = false;
      for (let i = this.shutters.length - 1; i >= 0; i--) {
        this.shutters[i].turnsLeft--;
        if (this.shutters[i].turnsLeft <= 0) this.shutters.splice(i, 1);
      }
      return events;
    }

    for (const room of working) {
      room.grateOpenTurns = 0;

      // 1. Hidden Latent AI Shortcuts tick & rupture with `git blame` consequences!
      if (room.latentDefect) {
        room.latentDefect.turnsLeft -= 1;
        if (room.latentDefect.turnsLeft <= 0) {
          const rawAuthor = room.latentDefect.authorId;
          const culprit = this.resolveGitBlameAuthor(rawAuthor);
          room.latentDefect = null;
          room.patchState = 'none';
          room.patchedBy = null;
          room.shieldReady = false;

          if (this.managers[culprit]) {
            this.managers[culprit].stats.demosBurst++;
            if (this.managers[culprit].status === 'active') {
              this.managers[culprit].exposedTurns = 2;
              this.addBaseOffer(culprit, -240);
              this.pushFeed(
                'alert',
                'GIT BLAME',
                `🚨 ${RIVAL_PROFILES[culprit].name}'s AI Shortcut ruptured in ${room.shortName} (-$240K Clawback)!`,
              );
            }
          }
          if (this.playerPerks.has('thought_leader_podcast') && this.player.status === 'active') {
            this.addBaseOffer(this.playerId, 110);
          }

          this.setRoomCrisis(room.id, 'sev1_leak', null);
          this.addRoomWater(room.id, 2, culprit);
          if (this.shipConfig.specialRule === 'volatile_demos') {
            const adj = this.getAdjacentDeckRooms(room)[0];
            if (adj) this.addRoomWater(adj.id, 1, culprit);
          }
          events.push({
            type: 'explosion',
            roomId: room.id,
            deck: room.deck,
            x: room.x + room.width * 0.68,
            label: `💥 ${RIVAL_PROFILES[culprit].name.toUpperCase()} AI SLOP (+2🌊)!`,
          });
          continue;
        }
      }

      if (!room.crisis) continue;

      if (room.crisis.kind === 'ai_demo_bomb') {
        room.crisis.turnsLeft -= 1;
        if (room.crisis.turnsLeft <= 0) {
          const planter = room.crisis.ownerId;
          if (planter && this.managers[planter]) this.managers[planter].stats.demosBurst++;
          if (this.playerPerks.has('thought_leader_podcast') && this.player.status === 'active') {
            this.addBaseOffer(this.playerId, 110);
          }
          this.setRoomCrisis(room.id, 'sev1_leak', null);
          this.addRoomWater(room.id, 2, planter ?? undefined);
          if (this.shipConfig.specialRule === 'volatile_demos') {
            const adj = this.getAdjacentDeckRooms(room)[0];
            if (adj) this.addRoomWater(adj.id, 1, planter ?? undefined);
          }
          events.push({
            type: 'explosion',
            roomId: room.id,
            deck: room.deck,
            x: room.x + room.width * 0.68,
            label:
              this.shipConfig.specialRule === 'volatile_demos'
                ? '💥 +2🌊 & SPLASH!'
                : '💥 +2🌊 FLOOD!',
          });
        }
      } else {
        this.addRoomWater(room.id, 1);
        leakTicks.push({
          roomId: room.id,
          deck: room.deck,
          x: room.x + room.width * 0.68,
          deltaWater: 1,
        });
      }
    }

    for (let i = this.shutters.length - 1; i >= 0; i--) {
      this.shutters[i].turnsLeft--;
      if (this.shutters[i].turnsLeft <= 0) this.shutters.splice(i, 1);
    }

    leakTicks.push(...this.stepRisingTide());

    if (leakTicks.length > 0) {
      events.push({ type: 'leak_tick_batch', ticks: leakTicks });
    }

    this.recomputeGlobalFloodAndTilt();
    return events;
  }

  private stepScheduledHelicopterTurn(): SimAnimEvent[] {
    const h = this.helicopter;
    const events: SimAnimEvent[] = [];
    if (h.phase === 'exhausted') return events;

    if (h.phase === 'hovering') {
      // 2-Turn Contested Window: Touchdown Turn (`turnsLeft > 1`) holds open for 1 final showdown turn!
      if (h.turnsLeft > 1) {
        h.turnsLeft -= 1;
        return events;
      }

      const boardedEvt = this.resolveHelipadBiddingShowdown();
      if (boardedEvt) {
        events.push(boardedEvt);
        return events;
      }

      h.turnsLeft = 0;
      const curSched = this.scheduledChoppers.find((c) => c.chopperNumber === h.chopperNumber);
      if (curSched) curSched.departed = true;
      this.advanceToNextChopperOrEnd();
    }

    return events;
  }

  private resolveHelipadBiddingShowdown(): SimAnimEvent | null {
    const h = this.helicopter;
    const contenders = this.getHelipadContenders();

    if (contenders.length === 0) return null;

    contenders.sort((a, b) => {
      const compA = this.calculateLiveCompBreakdown(a.id, h.chopperNumber).totalCompK;
      const compB = this.calculateLiveCompBreakdown(b.id, h.chopperNumber).totalCompK;
      if (compB !== compA) return compB - compA;
      return a.isPlayer ? -1 : 1;
    });

    const winner = contenders[0];
    const losers = contenders.slice(1);
    const breakdown = this.calculateLiveCompBreakdown(winner.id, h.chopperNumber);

    winner.status = 'escaped';
    winner.escapedChopperIndex = h.chopperNumber;
    winner.compBreakdown = breakdown;
    winner.compEarnedK = breakdown.totalCompK;
    this.escapedOrder.push(winner.id);

    const curSched = this.scheduledChoppers.find((c) => c.chopperNumber === h.chopperNumber);
    if (curSched) {
      curSched.departed = true;
      curSched.winnerId = winner.id;
    }

    // Out-bid managers keep standing on the Helipad but lose their stake.
    for (const loser of losers) {
      this.addBaseOffer(loser.id, 150);
      loser.seatStaked = false;
      this.setBark(loser.id, this.rng.pick(RIVAL_PROFILES[loser.id].foiledBarks), 2);
    }

    if (
      winner.id !== this.playerId &&
      this.player.status === 'active' &&
      !losers.some((l) => l.id === this.playerId) &&
      this.getBadgeCount(this.playerId) >= 2
    ) {
      this.player.declinedChopperCount++;
      this.addBaseOffer(this.playerId, 180);
    }

    this.pushFeed(
      'linkedin',
      winner.name,
      RIVAL_PROFILES[winner.id].linkedinPost(h.offerTitle, breakdown.totalCompK),
      winner.portraitKey,
    );

    this.triggerReOrgCascade(winner);

    const animEvent: SimAnimEvent = {
      type: 'chopper_escape',
      managerId: winner.id,
      compK: breakdown.totalCompK,
      offerTitle: h.offerTitle,
      outbidLosers: losers.map((l) => l.id),
    };

    if (winner.id === this.playerId) {
      this.outbidCountOnEscape = losers.length;
      this.advanceToNextChopperOrEnd();
      this.simulatePostPlayerExitAftermath();
      return animEvent;
    }

    this.advanceToNextChopperOrEnd();
    return animEvent;
  }

  private simulatePostPlayerExitAftermath(): void {
    const p = this.player;
    this.postExitLog = [];
    const hiddenMinesLeft = this.getWorkingRooms().filter(
      (r) => r.latentDefect?.authorId === this.playerId,
    ).length;
    if (hiddenMinesLeft > 0) {
      this.postExitLog.push(
        `🤫 Left ${hiddenMinesLeft} disguised AI Shortcut${hiddenMinesLeft > 1 ? 's' : ''} ticking aboard!`,
      );
    }

    // Fast-simulate remaining ship turns so we see if a Rival out-earns us OR Saves the Ship!
    for (let guard = 0; guard < 9 && this.helicopter.phase !== 'exhausted'; guard++) {
      if (this.isShipSinking) {
        this.postExitLog.push(`🌊 S.S. Synergy sank in Round ${this.sprint} behind your chopper!`);
        break;
      }

      const activeRivals = this.activeManagerIds.filter(
        (id) => id !== this.playerId && this.managers[id].status === 'active',
      );
      if (activeRivals.length === 0) break;

      // Check if a Lone Turnaround Loyalist Rival stabilized the hull!
      if (
        this.sprint >= 7 &&
        activeRivals.length === 1 &&
        this.managers[activeRivals[0]].agenda === 'turnaround_loyalist' &&
        this.reinforcedRoomCount >= this.saveShipReinforcedTarget &&
        this.submergedRoomCount === 0
      ) {
        const savior = activeRivals[0];
        this.saviorWinnerId = savior;
        this.postExitLog.push(
          `⚓ ${RIVAL_PROFILES[savior].name} stayed behind & reinforced ${this.reinforcedRoomCount}/${this.workingRoomCount} rooms — Turnaround IPO invalidated your parachute!`,
        );
        this.helicopter.phase = 'exhausted';
        this.outcome = 'rival_saved_ship';
        return;
      }

      this.beginNextSprint(true);
      this.turnOrder = this.computeInitiative();
      this.initiativeClaims = [];
      for (const rid of this.turnOrder) {
        if (rid !== this.playerId && this.managers[rid].status === 'active') {
          this.beginTurn(rid);
          RivalAIController.executeTurn(this, rid);
        }
      }
      this.stepScheduledHelicopterTurn();
      this.stepCrisesAndHydraulicsTurn();
    }

    // Assign sunk scapegoat for next-quarter Grudge tracking
    const unescapedRivals = this.activeManagerIds.filter(
      (id) => id !== this.playerId && this.managers[id].status !== 'escaped',
    );
    if (unescapedRivals.length > 0) {
      unescapedRivals.sort(
        (a, b) =>
          this.calculateLiveCompBreakdown(a).totalCompK -
          this.calculateLiveCompBreakdown(b).totalCompK,
      );
      this.sunkScapegoatId = unescapedRivals[0];
      this.managers[unescapedRivals[0]].status = 'sunk';
    }

    // Compare $TC among all Helicopter Escapees!
    const escapedRivals = this.activeManagerIds
      .filter((id) => id !== this.playerId && this.managers[id].status === 'escaped')
      .sort((a, b) => this.managers[b].compEarnedK - this.managers[a].compEarnedK);

    const topRivalEscapee = escapedRivals[0];
    // Banking is safe: a seat on the chopper is always a win. What staying aboard longer
    // buys (at the risk of going down with the ship) is the Top Earner bonus.
    if (topRivalEscapee && this.managers[topRivalEscapee].compEarnedK > p.compEarnedK) {
      this.outbidByRivalId = topRivalEscapee;
      this.postExitLog.push(
        `💼 ${RIVAL_PROFILES[topRivalEscapee].name} escaped later with $${this.managers[topRivalEscapee].compEarnedK}K (beating your $${p.compEarnedK}K): no Top Earner bonus.`,
      );
    } else {
      this.topEarnerBonusK = Math.round(p.compEarnedK * GameSimulation.TOP_EARNER_BONUS_RATE);
      p.compEarnedK += this.topEarnerBonusK;
      if (p.compBreakdown) {
        p.compBreakdown = {
          ...p.compBreakdown,
          totalCompK: p.compEarnedK,
          effectiveBaseK: p.compEarnedK,
          signingCashK: Math.round(p.compEarnedK * 0.28),
        };
      }
      this.postExitLog.push(
        `👑 TOP EARNER: nobody who got off the ship out-earned you. +$${this.topEarnerBonusK}K bonus!`,
      );
    }

    this.helicopter.phase = 'exhausted';
    this.outcome = 'player_escaped';
  }

  private advanceToNextChopperOrEnd(): void {
    const h = this.helicopter;
    const nextSched = this.scheduledChoppers.find((c) => !c.departed);
    if (!nextSched) {
      h.phase = 'exhausted';
      if (this.player.status === 'active') {
        // Instead of automatic loss, the Lone Staying Player enters the 2-Turn FINAL STAND to Save the Ship!
        if (this.finalStandTurnsLeft === 0) {
          this.finalStandTurnsLeft = 2;
          return;
        }
      }
      return;
    }

    h.chopperNumber = nextSched.chopperNumber;
    h.arrivalSprint = nextSched.arrivalSprint;
    h.bonusCompK = nextSched.bonusK;
    h.offerTitle = nextSched.title;
    h.phase = 'idle';
    h.turnsLeft = Math.max(1, nextSched.arrivalSprint - this.sprint);
  }

  private triggerReOrgCascade(escapee: ManagerState): void {
    const remainingIds = this.activeManagerIds.filter(
      (id) => this.managers[id].status === 'active',
    );
    if (remainingIds.length === 0) return;

    // Headcount Layoff Pressure: each departing Helicopter strains un-reinforced compartments!
    const vulnerable = this.getWorkingRooms().filter((r) => r.patchState !== 'reinforced');
    if (vulnerable.length > 0) {
      const strained = this.rng.pick(vulnerable);
      this.addRoomWater(strained.id, 1);
      if (!strained.crisis) {
        this.setRoomCrisis(strained.id, 'sev1_leak', null);
      }
    }

    const abandonedRooms = this.rooms.filter((r) => r.ownerId === escapee.id);
    for (const room of abandonedRooms) {
      remainingIds.sort(
        (a, b) => this.getManagerOwnedRooms(a).length - this.getManagerOwnedRooms(b).length,
      );
      room.ownerId = remainingIds[0];
    }
    this.recomputeGlobalFloodAndTilt();
  }

  private completePlayerSaveShipVictory(): void {
    const p = this.player;
    const live = this.calculateLiveCompBreakdown(this.playerId);
    const turnaroundBonusK = 2200;
    const totalCompK = live.baseOfferK + turnaroundBonusK;
    p.status = 'escaped';
    p.compEarnedK = totalCompK;
    p.compBreakdown = {
      ...live,
      chopperBonusK: turnaroundBonusK,
      effectiveBaseK: totalCompK,
      totalCompK,
      signingCashK: Math.round(totalCompK * 0.3),
    };
    this.saviorWinnerId = this.playerId;
    this.helicopter.phase = 'exhausted';
    this.outcome = 'player_saved_ship';
  }

  private checkEndConditions(): void {
    if (this.outcome !== 'ongoing') return;

    // 1. Hull Sink Check
    if (this.isShipSinking) {
      for (const id of this.activeManagerIds) {
        if (this.managers[id].status !== 'escaped') {
          this.managers[id].status = 'sunk';
        }
      }
      this.sunkScapegoatId = this.playerId;
      this.outcome = this.player.status === 'escaped' ? 'player_escaped' : 'ship_sunk';
      if (this.outcome === 'ship_sunk') {
        // Near-miss summary: how close the player was to banking it.
        const h = this.helicopter;
        const unbanked = this.calculateLiveCompBreakdown(this.playerId).totalCompK;
        const away = Math.max(0, h.arrivalSprint - this.sprint);
        this.postExitLog = [
          `🌊 Went down in Round ${this.sprint} with $${unbanked}K unbanked.`,
          h.phase === 'exhausted'
            ? '🚁 The last chopper had already gone.'
            : h.phase === 'hovering'
              ? `🚁 Chopper #${h.chopperNumber} was on the pad. One staked seat would have banked it.`
              : `🚁 Chopper #${h.chopperNumber} was ${away} round${away === 1 ? '' : 's'} away.`,
        ];
      }
      return;
    }

    const playerReinforcedCount = this.getWorkingRooms().filter(
      (r) => r.patchState === 'reinforced' && r.patchedBy === this.playerId && !r.latentDefect,
    ).length;
    // The player only gets credit for the turnaround if most of the standing steel is theirs.
    const playerEarnedTurnaround =
      this.player.badges.impact &&
      this.player.stats.realFixes + this.shortcutsCaughtByPlayer >= 2 &&
      playerReinforcedCount >= this.playerReinforcedCreditTarget;

    // 2. Full Hull Turnaround Victory (Round 6+: enough 🛡️ Reinforced rooms + every room ≤ 1/4 Water!)
    if (
      this.player.status === 'active' &&
      playerEarnedTurnaround &&
      this.sprint >= 6 &&
      this.reinforcedRoomCount >= this.saveShipReinforcedTarget &&
      this.getWorkingRooms().every((r) => r.water <= 1 && !r.latentDefect)
    ) {
      this.completePlayerSaveShipVictory();
      return;
    }

    // 3. Lone Manager 2-Turn Final Stand Resolution!
    if (this.player.status === 'active' && this.helicopter.phase === 'exhausted') {
      if (this.finalStandTurnsLeft > 0) {
        this.finalStandTurnsLeft -= 1;
        // Final Stand Storm Pressure on un-reinforced rooms
        const unreinforced = this.getWorkingRooms().filter((r) => r.patchState !== 'reinforced');
        if (unreinforced.length > 0 && this.finalStandTurnsLeft > 0) {
          this.addRoomWater(this.rng.pick(unreinforced).id, 1);
        }
        if (this.finalStandTurnsLeft === 0) {
          if (
            playerEarnedTurnaround &&
            this.reinforcedRoomCount >= this.finalStandReinforcedTarget &&
            this.submergedRoomCount === 0
          ) {
            this.completePlayerSaveShipVictory();
          } else {
            this.player.status = 'sunk';
            this.sunkScapegoatId = this.playerId;
            this.outcome = 'player_scapegoated';
          }
        }
      }
    }
  }

  // ==================== NEXT TURN, SUPPLY CRATES & CURVEBALL EVENTS ====================

  /** The scheduled crate drop: always the Cargo Hold (if it is not already holding one). */
  private spawnCargoCrate(): void {
    const cargo = this.getRoom('cargo');
    if (!cargo || cargo.lootCrate) return;
    const items: LootItemId[] = ['patch_kit', 'offer_wire', 'reorg_memo'];
    cargo.lootCrate = this.rng.pick(items);
  }

  /** Bonus crates (Dual Cargo, Rogue Swell) wash up in a random lower or wet room. */
  private spawnSupplyCrate(): void {
    const candidates = this.getWorkingRooms().filter((r) => !r.lootCrate && r.id !== 'cargo');
    if (candidates.length === 0) return;
    const lowerOrWet = candidates.filter((r) => r.deck === 1 || r.water >= 1);
    const chosen = this.rng.pick(lowerOrWet.length > 0 ? lowerOrWet : candidates);
    const items: LootItemId[] = ['patch_kit', 'offer_wire', 'reorg_memo'];
    chosen.lootCrate = this.rng.pick(items);
  }

  private triggerMidVoyageEvent(): void {
    const pool: VoyageEventId[] = ['bounty_leader', 'investor_fomo', 'fire_drill', 'rogue_swell'];
    const picked = this.rng.pick(pool);

    if (picked === 'bounty_leader') {
      const leader = RIVAL_PROFILES[this.getTopLeaderId()].name;
      this.activeEvent = {
        id: 'bounty_leader',
        title: `🎯 BOUNTY ON ${leader.toUpperCase()}`,
        detail: `Network & Sabotage plays targeting #1 pay +$140K extra!`,
        turnsLeft: 2,
      };
    } else if (picked === 'investor_fomo') {
      this.helicopter.bonusCompK += 350;
      const curSched = this.scheduledChoppers.find(
        (c) => c.chopperNumber === this.helicopter.chopperNumber,
      );
      if (curSched) curSched.bonusK += 350;
      this.activeEvent = {
        id: 'investor_fomo',
        title: `⚡ INVESTOR FOMO`,
        detail: `Chopper #${this.helicopter.chopperNumber} Seat Bonus boosted by +$350K!`,
        turnsLeft: 2,
      };
    } else if (picked === 'fire_drill') {
      this.pauseLeaksNextTurn = true;
      for (const id of this.activeManagerIds) {
        this.managers[id].gadgetCooldown = Math.max(0, this.managers[id].gadgetCooldown - 1);
      }
      this.activeEvent = {
        id: 'fire_drill',
        title: `🧯 ALL-HANDS PUMP DRILL`,
        detail: `Leaks pause this turn & Gadget cooldowns reduced by -1T!`,
        turnsLeft: 1,
      };
    } else if (picked === 'rogue_swell') {
      for (const rm of this.getWorkingRooms().filter((r) => r.deck === 1 && r.water < 3)) {
        this.addRoomWater(rm.id, 1);
      }
      this.spawnSupplyCrate();
      this.activeEvent = {
        id: 'rogue_swell',
        title: `🌊 ROGUE SWELL + LOOT`,
        detail: `Lower rooms took +1🌊 and a bonus 🎁 Supply Crate washed aboard!`,
        turnsLeft: 1,
      };
    }
  }

  public evaluateVoyageMedals(): VoyageMedal[] {
    const p = this.player;
    const medals: VoyageMedal[] = [];
    if (this.outcome !== 'player_escaped' && this.outcome !== 'player_saved_ship') {
      return medals;
    }

    if (this.outcome === 'player_saved_ship') {
      medals.push({
        id: 'turnaround_savior',
        name: 'Principal Savior',
        icon: '⚓',
        bonusCashK: 140,
        reason: 'Saved S.S. Synergy & invalidated every quitter parachute!',
      });
    }
    if (this.shortcutsCaughtByPlayer >= 1) {
      medals.push({
        id: 'git_blame_detective',
        name: 'Git Blame Detective',
        icon: '🔍',
        bonusCashK: 85,
        reason: `Exposed ${this.shortcutsCaughtByPlayer} disguised Rival AI Shortcut${this.shortcutsCaughtByPlayer > 1 ? 's' : ''}`,
      });
    }
    if (this.outcome === 'player_escaped' && p.stats.aiDemos >= 2) {
      medals.push({
        id: 'clean_getaway',
        name: 'Clean Getaway',
        icon: '🤫',
        bonusCashK: 80,
        reason: 'Escaped cleanly after shipping AI Shortcuts!',
      });
    }

    const maxMyWater = this.getManagerMaxWater(this.playerId);
    if (maxMyWater === 0) {
      medals.push({
        id: 'dry_boots',
        name: 'Dry-Boots Architect',
        icon: '🧼',
        bonusCashK: 65,
        reason: 'Finished with your home room at 0/4 Dry',
      });
    }
    if (this.outbidCountOnEscape >= 1) {
      medals.push({
        id: 'hostile_outbidder',
        name: 'Hostile Outbidder',
        icon: '👑',
        bonusCashK: 75,
        reason: `Out-bid ${this.outbidCountOnEscape} Rival${this.outbidCountOnEscape > 1 ? 's' : ''} on the Helipad`,
      });
    }
    if ((p.escapedChopperIndex ?? 0) >= 2) {
      medals.push({
        id: 'iron_nerves',
        name: 'Iron Nerves',
        icon: '💎',
        bonusCashK: 90,
        reason: `Held out for Executive Chopper #${p.escapedChopperIndex}`,
      });
    }
    return medals;
  }

  private beginNextSprint(skipPlayerHand = false): SimAnimEvent[] {
    this.sprint += 1;
    this.stationClaims = {};
    this.captainsLogSeenBy = [];
    this.roundBounty = null;

    if (this.activeEvent) {
      this.activeEvent.turnsLeft -= 1;
      if (this.activeEvent.turnsLeft <= 0) this.activeEvent = null;
    }

    const h = this.helicopter;
    if (h.phase !== 'exhausted') {
      if (h.phase === 'idle' || h.phase === 'approaching') {
        if (this.sprint >= h.arrivalSprint) {
          h.phase = 'hovering';
          h.turnsLeft = this.mutator.id === 'zirp_hangover' ? 1 : 2;
        } else if (this.sprint === h.arrivalSprint - 1) {
          h.phase = 'approaching';
          h.turnsLeft = 1;
        } else {
          h.turnsLeft = h.arrivalSprint - this.sprint;
        }
      }
    }

    // A loot crate lands in the Cargo Hold every 2 rounds: first manager to walk in takes it.
    if (this.sprint % 2 === 0) {
      this.spawnCargoCrate();
      if (this.shipConfig.specialRule === 'dual_crates') {
        this.spawnSupplyCrate();
      }
    }

    // Roll Mid-Voyage Curveball Events on Turn 4 & Turn 8!
    if (this.sprint === 4 || this.sprint === 8) {
      this.triggerMidVoyageEvent();
    }

    // Sovereign Megaliner Category-5 Storm Surge after Turn 7!
    if (this.shipConfig.specialRule === 'storm_surge' && this.sprint >= 8) {
      const lowerRooms = this.getWorkingRooms().filter((r) => r.deck === 1);
      if (lowerRooms.length > 0) {
        this.addRoomWater(this.rng.pick(lowerRooms).id, 1);
      }
    }

    // 1. Promote last turn's forecasted leaks into active leaks!
    let spawnedFromForecast = 0;
    for (const rm of this.getWorkingRooms()) {
      if (rm.forecastCrisis) {
        const kind = rm.forecastCrisis;
        rm.forecastCrisis = null;
        if (!rm.crisis) {
          this.setRoomCrisis(rm.id, kind, null);
          spawnedFromForecast++;
          // A leak that opens (i.e. was not absorbed by reinforced steel) lets water in at once.
          if (rm.crisis) this.addRoomWater(rm.id, 1);
        }
      }
    }

    // Fallback if no forecast existed yet
    if (spawnedFromForecast === 0) {
      const emptyNow = this.getWorkingRooms().filter((r) => !r.crisis);
      if (emptyNow.length > 0) {
        this.setRoomCrisis(this.rng.pick(emptyNow).id, 'sev1_leak', null);
      }
    }

    // 2. The two-rounds-out leaks (seen only via the Captain's Log) become next round's
    //    public forecast, and a fresh hidden batch is rolled behind them.
    for (const rm of this.getWorkingRooms()) {
      if (rm.deepForecast) {
        if (!rm.crisis) rm.forecastCrisis = rm.deepForecast;
        rm.deepForecast = null;
      }
    }
    this.rollDeepForecasts();
    this.rollRoundBounty();

    this.refreshSprintBudgetsForAll();
    if (!skipPlayerHand && this.player.status === 'active') {
      this.drawPlayerHand();
    }

    return [];
  }

  public refreshSprintBudgetsForAll(): void {
    for (const id of this.activeManagerIds) {
      const m = this.managers[id];
      if (m.barkTurns > 0) m.barkTurns--;
      if (m.exposedTurns > 0) m.exposedTurns--;
      if (m.gadgetCooldown > 0) m.gadgetCooldown--;
      m.embargoActive = false;
      if (m.status !== 'active') continue;
      // MP/AP themselves refresh at the start of each manager's own turn (beginTurn).
      m.maxMp = MP_PER_TURN + (m.elite ? 1 : 0);
      m.maxAp = AP_PER_TURN;
      m.recruiterCalledThisSprint = false;
    }
  }

  public recomputeGlobalFloodAndTilt(): void {
    const working = this.getWorkingRooms();
    let sumWater = 0;
    let leftMass = 0;
    let rightMass = 0;
    for (const room of working) {
      room.water = Math.max(0, Math.min(MAX_ROOM_WATER, Math.round(room.water)));
      sumWater += room.water;
      if (room.col === 0) leftMass += room.water;
      else if (room.col === 2) rightMass += room.water;
    }
    const maxW = Math.max(1, working.length * MAX_ROOM_WATER);
    this.globalFlood = (sumWater / maxW) * 100;
    this.shipTiltDeg = Math.max(
      -16,
      Math.min(16, ((rightMass - leftMass) / Math.max(1, working.length)) * 6.5),
    );
  }

  public setBark(id: ManagerId, text: string, durationTurns = 1): void {
    const m = this.managers[id];
    if (!m) return;
    m.bark = text;
    m.barkTurns = durationTurns;
  }

  public pushFeed(
    kind: FeedEvent['kind'],
    speaker: string,
    text: string,
    portraitKey?: string,
  ): void {
    this.feed.unshift({
      id: this.nextEntityId++,
      kind,
      speaker,
      portraitKey,
      text,
      sprint: this.sprint,
    });
    if (this.feed.length > 24) this.feed.pop();
  }
}
