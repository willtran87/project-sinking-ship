import {
  CAMPAIGN_SHIPS,
  DECK_KIT_CATALOG,
  DEFAULT_MANAGER_LOADOUTS,
  GADGET_CATALOG,
  MUTATOR_CATALOG,
  PERK_CATALOG,
} from '../content/satire';
import {
  CareerDifficulty,
  CareerRunState,
  DeckCardId,
  DeckKitId,
  GadgetId,
  ManagerId,
  MutatorDef,
  PerkDef,
  PerkId,
  PlayerLoadout,
  VoyageMedal,
} from './types';

export class SeededSimpleRng {
  private s: number;
  constructor(seed = Date.now()) {
    this.s = seed % 2147483647;
    if (this.s <= 0) this.s += 2147483646;
  }
  next(): number {
    this.s = (this.s * 16807) % 2147483647;
    return (this.s - 1) / 2147483646;
  }
  pick<T>(arr: readonly T[]): T {
    return arr[Math.floor(this.next() * arr.length)];
  }
}

export interface MetaUnlockRecord {
  unlockAllSandbox: boolean;
  unlockedGadgets: GadgetId[];
  unlockedPerks: PerkId[];
  totalWins: number;
}

const META_STORAGE_KEY = 'ss_synergy_meta_unlocks_v1';

export class CareerManager {
  public state: CareerRunState;
  public meta: MetaUnlockRecord;
  private rng: SeededSimpleRng;

  constructor(seed?: number, playerId: ManagerId = 'justin') {
    this.rng = new SeededSimpleRng(seed);
    this.meta = this.loadMetaUnlocks();
    this.state = this.createFreshState(playerId);
  }

  private loadMetaUnlocks(): MetaUnlockRecord {
    const fallback: MetaUnlockRecord = {
      unlockAllSandbox: false,
      unlockedGadgets: ['bilge_vacuum', 'viral_embargo', 'poach_hook', 'mag_clamp'],
      unlockedPerks: PERK_CATALOG.filter((p) => p.unlockedByDefault !== false).map((p) => p.id),
      totalWins: 0,
    };
    try {
      const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(META_STORAGE_KEY) : null;
      if (!raw) return fallback;
      const parsed = JSON.parse(raw) as Partial<MetaUnlockRecord>;
      return {
        unlockAllSandbox: Boolean(parsed.unlockAllSandbox),
        unlockedGadgets: Array.isArray(parsed.unlockedGadgets)
          ? (parsed.unlockedGadgets as GadgetId[])
          : fallback.unlockedGadgets,
        unlockedPerks: Array.isArray(parsed.unlockedPerks)
          ? (parsed.unlockedPerks as PerkId[])
          : fallback.unlockedPerks,
        totalWins: typeof parsed.totalWins === 'number' ? parsed.totalWins : 0,
      };
    } catch {
      return fallback;
    }
  }

  private saveMetaUnlocks(): void {
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(META_STORAGE_KEY, JSON.stringify(this.meta));
      }
    } catch {
      // ignore storage errors in headless tests
    }
  }

  public isGadgetUnlocked(id: GadgetId): boolean {
    if (this.meta.unlockAllSandbox) return true;
    return GADGET_CATALOG[id].unlockedByDefault || this.meta.unlockedGadgets.includes(id);
  }

  public isPerkUnlocked(id: PerkId): boolean {
    if (this.meta.unlockAllSandbox) return true;
    const def = PERK_CATALOG.find((p) => p.id === id);
    return (def?.unlockedByDefault !== false) || this.meta.unlockedPerks.includes(id);
  }

  public toggleUnlockAllSandbox(): boolean {
    this.meta.unlockAllSandbox = !this.meta.unlockAllSandbox;
    this.saveMetaUnlocks();
    return this.meta.unlockAllSandbox;
  }

  public createFreshState(playerId: ManagerId = 'justin', customLoadout?: PlayerLoadout): CareerRunState {
    const loadout: PlayerLoadout = customLoadout
      ? { ...customLoadout }
      : { ...DEFAULT_MANAGER_LOADOUTS[playerId], difficulty: 'standard' };
    const difficulty: CareerDifficulty = loadout.difficulty ?? 'standard';
    loadout.difficulty = difficulty;

    return {
      playerId,
      loadout,
      difficulty,
      upgradedCards: [],
      removedCards: [],
      gadgetOverclocks: 0,
      pipPenaltyNextShip: false,
      pendingMutatorId: null,
      currentShipIndex: 0,
      totalCompK: 0,
      signingCashK: 0,
      bonusShutters: 0,
      perks: [loadout.startingPerkId],
      grudgeHolders: [],
      shipsCleared: 0,
      totalGrifts: 0,
      totalRealFixes: 0,
      totalEngineersBurned: 0,
      lastVoyageMedals: [],
      history: [],
    };
  }

  public setSelectedCharacter(playerId: ManagerId, resetKitToDefault = true): void {
    const prevDiff = this.state.difficulty ?? 'standard';
    this.state.playerId = playerId;
    if (resetKitToDefault) {
      this.state.loadout = { ...DEFAULT_MANAGER_LOADOUTS[playerId], difficulty: prevDiff };
      this.state.difficulty = prevDiff;
      this.state.perks = [this.state.loadout.startingPerkId];
    }
  }

  public updateLoadout(partial: Partial<PlayerLoadout>): void {
    this.state.loadout = { ...this.state.loadout, ...partial };
    if (partial.difficulty) {
      this.state.difficulty = partial.difficulty;
    }
    if (partial.startingPerkId) {
      const others = this.state.perks.filter((p) => p !== partial.startingPerkId);
      this.state.perks = [partial.startingPerkId, ...others.slice(0, 2)];
    }
  }

  public randomizeLoadout(): PlayerLoadout {
    const gadgets = (Object.keys(GADGET_CATALOG) as GadgetId[]).filter((g) =>
      this.isGadgetUnlocked(g),
    );
    const kits = Object.keys(DECK_KIT_CATALOG) as DeckKitId[];
    const perks = PERK_CATALOG.filter((p) => this.isPerkUnlocked(p.id)).map((p) => p.id);

    const next: PlayerLoadout = {
      gadgetId: this.rng.pick(gadgets),
      deckKitId: this.rng.pick(kits),
      customDeckCards: undefined,
      startingPerkId: this.rng.pick(perks),
      shuffleRooms: this.state.loadout.shuffleRooms,
      difficulty: this.state.difficulty ?? 'standard',
    };
    this.state.loadout = next;
    this.state.perks = [next.startingPerkId];
    return next;
  }

  public getActiveDeckCards(): DeckCardId[] {
    const base =
      this.state.loadout.customDeckCards && this.state.loadout.customDeckCards.length >= 6
        ? [...this.state.loadout.customDeckCards]
        : [...DECK_KIT_CATALOG[this.state.loadout.deckKitId].cards];
    const removedSet = new Set(this.state.removedCards ?? []);
    const filtered = base.filter((c) => !removedSet.has(c));
    return filtered.length >= 6 ? filtered : base.slice(0, 6);
  }

  public upgradeCard(cardId: DeckCardId): void {
    if (!this.state.upgradedCards.includes(cardId)) {
      this.state.upgradedCards.push(cardId);
    }
  }

  public buyExtraCardUpgrade(cardId: DeckCardId, costCashK = 85): boolean {
    if (this.state.upgradedCards.includes(cardId)) return false;
    if (this.state.signingCashK < costCashK) return false;
    this.state.signingCashK -= costCashK;
    this.state.upgradedCards.push(cardId);
    return true;
  }

  public shredCardFromKit(cardId: DeckCardId, costCashK = 80): boolean {
    const active = this.getActiveDeckCards();
    if (active.length <= 6 || !active.includes(cardId)) return false;
    if (this.state.signingCashK < costCashK) return false;
    this.state.signingCashK -= costCashK;
    if (!this.state.removedCards.includes(cardId)) {
      this.state.removedCards.push(cardId);
    }
    return true;
  }

  public overclockGadget(costCashK = 105): boolean {
    if (this.state.gadgetOverclocks >= 2) return false;
    if (this.state.signingCashK < costCashK) return false;
    this.state.signingCashK -= costCashK;
    this.state.gadgetOverclocks += 1;
    return true;
  }

  public resetRun(seed?: number, playerId?: ManagerId, keepLoadout = true): void {
    const chosen = playerId ?? this.state?.playerId ?? 'justin';
    const preservedLoadout =
      keepLoadout && this.state?.playerId === chosen ? this.state.loadout : undefined;
    this.rng = new SeededSimpleRng(seed);
    this.state = this.createFreshState(chosen, preservedLoadout);
  }

  public peekOrRollNextMutator(shipIndex = this.state.currentShipIndex): MutatorDef {
    if (shipIndex === 0) {
      this.state.pendingMutatorId = 'none';
      return MUTATOR_CATALOG[0];
    }
    if (this.state.pendingMutatorId) {
      const existing = MUTATOR_CATALOG.find((m) => m.id === this.state.pendingMutatorId);
      if (existing) return existing;
    }
    const nonDefault = MUTATOR_CATALOG.filter((m) => m.id !== 'none');
    const picked = this.rng.pick(nonDefault);
    this.state.pendingMutatorId = picked.id;
    return picked;
  }

  public rollMutatorForCurrentShip(): MutatorDef {
    const mut = this.peekOrRollNextMutator(this.state.currentShipIndex);
    this.state.pendingMutatorId = null;
    return mut;
  }

  public rollPerkChoices(count = 3): PerkDef[] {
    const owned = new Set(this.state.perks);
    const pool = PERK_CATALOG.filter((p) => !owned.has(p.id));
    const copy = [...pool];
    const picked: PerkDef[] = [];
    while (picked.length < count && copy.length > 0) {
      const idx = Math.floor(this.rng.next() * copy.length);
      picked.push(copy.splice(idx, 1)[0]);
    }
    return picked;
  }

  public grantFreePerk(perkId: PerkId): void {
    if (!this.state.perks.includes(perkId)) {
      this.state.perks.push(perkId);
    }
  }

  public buyBonusPerk(perkId: PerkId): boolean {
    const def = PERK_CATALOG.find((p) => p.id === perkId);
    if (!def || this.state.perks.includes(perkId)) return false;
    if (this.state.signingCashK < def.costCashK) return false;
    this.state.signingCashK -= def.costCashK;
    this.state.perks.push(perkId);
    return true;
  }

  public buyBonusShutter(costCashK = 45): boolean {
    if (this.state.signingCashK < costCashK) return false;
    this.state.signingCashK -= costCashK;
    this.state.bonusShutters += 1;
    return true;
  }

  public getCareerRankTitle(): { rank: string; badgeColor: string } {
    const tc = this.state.totalCompK;
    if (tc >= 8000) return { rank: 'SOVEREIGN AI GOLDEN GOD', badgeColor: '#fde047' };
    if (tc >= 5200) return { rank: 'SERIAL PARACHUTE SVP', badgeColor: '#4ade80' };
    if (tc >= 2800) return { rank: 'PRINCIPAL VESTING ARCHITECT', badgeColor: '#38bdf8' };
    if (tc >= 1200) return { rank: 'LATERAL SURVIVOR EM', badgeColor: '#c084fc' };
    return { rank: 'ON-CALL BAG-HOLDER', badgeColor: '#f87171' };
  }

  public recordShipVictory(opts: {
    shipName: string;
    sprintsSurvived?: number;
    escapedOrder: ManagerId[];
    sunkManager: ManagerId | null;
    playerCompK: number;
    signingCashEarnedK?: number;
    medals?: VoyageMedal[];
    offerTitle: string;
    grifts: number;
    realFixes: number;
    engineersBurned: number;
  }): { careerCleared: boolean; quotaFailedLayoff: boolean; pipWarning: boolean } {
    const completedShip = CAMPAIGN_SHIPS[this.state.currentShipIndex];
    this.state.totalCompK += opts.playerCompK;
    const medalBonusCash = (opts.medals ?? []).reduce((s, m) => s + m.bonusCashK, 0);
    const cashEarned =
      (opts.signingCashEarnedK ?? Math.round(opts.playerCompK * 0.25)) + medalBonusCash;
    this.state.signingCashK += cashEarned;
    this.state.lastVoyageMedals = opts.medals ?? [];
    this.state.pipPenaltyNextShip = false;

    this.state.shipsCleared++;
    this.state.totalGrifts += opts.grifts;
    this.state.totalRealFixes += opts.realFixes;
    this.state.totalEngineersBurned += opts.engineersBurned;

    // Check Promotion Quota Gate if this ship has one!
    let quotaFailedLayoff = false;
    let pipWarning = false;
    if (
      completedShip?.quotaCompK &&
      this.state.currentShipIndex < CAMPAIGN_SHIPS.length - 1 &&
      this.state.totalCompK < completedShip.quotaCompK
    ) {
      if (this.state.difficulty === 'sev0') {
        quotaFailedLayoff = true;
      } else {
        pipWarning = true;
        this.state.pipPenaltyNextShip = true;
      }
    }

    // Unlock milestone Gadgets & Gear!
    this.meta.totalWins += 1;
    const unlockGadget = (g: GadgetId) => {
      if (!this.meta.unlockedGadgets.includes(g)) this.meta.unlockedGadgets.push(g);
    };
    const unlockPerk = (p: PerkId) => {
      if (!this.meta.unlockedPerks.includes(p)) this.meta.unlockedPerks.push(p);
    };
    unlockGadget('nitro_brew');
    unlockPerk('executive_fast_track');
    unlockPerk('lounge_black_card');
    if (this.state.totalGrifts >= 2) unlockGadget('remote_detonator');
    if (opts.playerCompK >= 2800 || this.state.shipsCleared >= 2) {
      unlockGadget('vip_pass');
      unlockPerk('golden_handcuffs');
    }
    this.saveMetaUnlocks();

    if (
      opts.sunkManager &&
      opts.sunkManager !== this.state.playerId &&
      !this.state.grudgeHolders.includes(opts.sunkManager)
    ) {
      this.state.grudgeHolders.push(opts.sunkManager);
    }

    this.state.history.push({
      shipName: opts.shipName,
      sprintsSurvived: opts.sprintsSurvived ?? 1,
      escapedOrder: opts.escapedOrder,
      sunkManager: opts.sunkManager,
      playerCompK: opts.playerCompK,
      offerTitle: opts.offerTitle,
    });

    this.state.currentShipIndex++;
    const careerCleared = this.state.currentShipIndex >= CAMPAIGN_SHIPS.length;
    if (!careerCleared && !quotaFailedLayoff) {
      this.peekOrRollNextMutator(this.state.currentShipIndex);
    }
    return { careerCleared, quotaFailedLayoff, pipWarning };
  }
}
