/**
 * Patch / Fix / Leave: the whole rule set, with no rendering.
 *
 * The code keeps its own names for the votes. Players see them as:
 *   patch → Vibe   ·   fix → Engineer   ·   leave → Resign   (stay → Stay, after a burst)
 *
 * Four, six or all eight managers sail together and vote on every leak.
 *
 * One voyage:
 *  - A deck holds one leak card per room. Each turn the top card flips. Each voyage deals the rooms
 *    small, medium and large leaks: a bigger leak pays more either way and does more damage if it
 *    bursts (small: no hull, medium: 1, large: 2). At 6 and 8 players, the first leak vibe coded
 *    each voyage grows a size as it goes back in the deck (day-one debt). At 8, small leaks are
 *    dealt toward the back of the deck, so late votes are more often a gamble on pay.
 *  - Fresh leak: everyone aboard secretly picks Patch, Fix or Leave.
 *      Patch  pays well, but the card is shuffled back into the deck.
 *      Fix    pays less, and the card is gone for good (a little more until anyone has
 *             vibe coded this voyage: the clean start).
 *      Leave  banks your voyage pay and takes you off the ship (see the chopper, below).
 *    The majority decides what happens to the leak, and only the winning side is paid.
 *    A tie goes to the fix.
 *  - A patched leak that flips again bursts: the room floods, the hull loses points by its size,
 *    and everyone aboard loses part of their unbanked pay, the managers who vibe coded that leak a
 *    little more (a small burst costs less, and no hull). They then pick Stay or Leave.
 *  - One chopper a voyage: nobody can resign until a patch has burst. Then everyone who resigns on
 *    the same turn leaves on it together, and it does not come back.
 *  - Hull at zero sinks the ship: everyone still aboard loses their voyage pay.
 *  See docs/balance-notes.md for how these numbers were tuned.
 *  - An empty deck means the ship makes port: everyone aboard banks their pay, plus a small bonus
 *    for each of their Engineer votes that carried.
 */

export type ManagerId = 'justin' | 'brian' | 'michael' | 'travis' | 'tim' | 'girish' | 'jj' | 'evan';
/** Everyone aboard, in seat order. */
export const MANAGER_IDS: ManagerId[] = ['justin', 'brian', 'michael', 'travis', 'tim', 'girish', 'jj', 'evan'];

export type Choice = 'patch' | 'fix' | 'leave' | 'stay';
export type RoomState = 'dry' | 'leaking' | 'patched' | 'fixed' | 'flooded';
export type ManagerStatus = 'aboard' | 'left' | 'sunk' | 'port';
export type VoyageOutcome = 'port' | 'sunk' | 'abandoned';
export type CardKind = 'leak' | 'burst';
/** How big a leak is: small, medium or large. */
export type LeakSize = 'S' | 'M' | 'L';
/** One size bigger (large stays large). */
export const upsized = (z: LeakSize): LeakSize => (z === 'S' ? 'M' : 'L');

export interface RoomDef {
  id: string;
  name: string;
  deck: 1 | 2 | 3;
  col: 0 | 1 | 2;
}

export const ROOMS: RoomDef[] = [
  { id: 'promenade', name: 'Roadmap Deck', deck: 3, col: 0 },
  { id: 'lounge', name: 'AI Lounge', deck: 3, col: 1 },
  { id: 'comms', name: 'Networking Room', deck: 3, col: 2 },
  { id: 'server', name: 'Server Room', deck: 2, col: 0 },
  { id: 'galley', name: 'Kitchen Sync', deck: 2, col: 1 },
  { id: 'platform', name: 'Platform', deck: 2, col: 2 },
  { id: 'infra', name: 'Infra Engine', deck: 1, col: 0 },
  { id: 'bilge', name: 'Data Pipeline', deck: 1, col: 1 },
  { id: 'cargo', name: 'Product Container', deck: 1, col: 2 },
];

export const ROOM_BY_ID: Record<string, RoomDef> = Object.fromEntries(ROOMS.map((r) => [r.id, r]));

/** Every tunable number in the game, in thousands of dollars where it is money. */
export const TUNING = {
  voyages: 5,
  maxHull: 3,
  patchPayK: 100,
  fixPayK: 45,
  /**
   * Leak sizes. Each voyage deals the nine rooms this many small, medium and large leaks. A bigger leak
   * pays more either way, and does more damage if it is vibe coded and comes back.
   */
  sizeMix: { S: 3, M: 4, L: 2 } as Record<LeakSize, number>,
  /** Per size: [Vibe pay ×, Engineer pay ×, hull points its burst takes]. */
  sizeEffects: { S: [0.5, 1, 0], M: [1, 1, 1], L: [1.5, 1.4, 2] } as Record<LeakSize, [number, number, number]>,
  /** A small leak bursting costs this share of unbanked pay instead, and does not raise Hazard Pay. */
  smallBurstLoss: 0.15,
  /** Clean start: what Engineer pays until anyone vibe codes this voyage (then it is fixPayK). */
  cleanFixPayK: 50,
  /**
   * Day-one debt (the first vibe code grows the leak): at tables of at least this many managers, the first leak vibe
   * coded each voyage grows a size (small to medium, medium to large) as it goes back in the deck. It
   * pays at the size it was. This contests the opening at 6 and 8, where vibe coding the first leaks
   * was nearly automatic; 4-player openings were already contested (see docs/balance-notes.md).
   */
  firstVibeGrowsMinCrew: 6,
  /**
   * Small leaks come late: at tables of at least this many managers, the voyage's small leaks are dealt
   * toward the back of the deck (large and medium stay mixed), so late votes are more often a gamble on
   * pay than a vote on doom. Each card's sort key is 1 for a small leak (0 otherwise) plus a random
   * 0..smallLateNoise, so the higher the noise the milder the skew. Sizes stay hidden until the flip,
   * so players never see the rule. Tuned at 8 only (see docs/balance-notes.md).
   */
  smallLateMinCrew: 8,
  smallLateNoise: 3.5,
  /** Hazard Pay: everything pays this much more per burst so far. */
  hazardPerBurst: 0.3,
  /** Share of unbanked voyage pay everyone aboard loses when a patch bursts. */
  burstLossShare: 0.4,
  /**
   * "Your patch, your outage": the share of their unbanked pay the managers who voted Vibe on the leak
   * that burst lose (everyone else aboard loses burstLossShare).
   */
  burstBlameShare: 0.41,
  /**
   * Making port pays everyone still aboard this much (times the voyage's pay step) for each of their
   * Engineer votes that carried this voyage.
   */
  portBonusPerFixK: 3,
  /** Later voyages pay more. */
  voyagePayStep: 0.25,
  /** Leaks the previous team already patched, per voyage (index 0 = first voyage). */
  legacyPatches: [0, 0, 1, 1, 1],
  /**
   * An inherited vibe-coded leak is never among this many cards at the top of the deck, so there is
   * always a vote or two before it can come back (otherwise one voyage in nine opened with a burst
   * before anyone had voted).
   */
  inheritedSafeCards: 2,
};

/** How many can sail: the player plus three, five or seven rivals. */
export const CREW_SIZES = [4, 6, 8] as const;
export type CrewSize = (typeof CREW_SIZES)[number];

/** The player plus `size - 1` rivals drawn at random, in seat order. */
export function pickCrew(me: ManagerId, size: number, rng: SeededRng): ManagerId[] {
  const others = rng.shuffle(MANAGER_IDS.filter((id) => id !== me)).slice(0, Math.max(0, size - 1));
  return MANAGER_IDS.filter((id) => id === me || others.includes(id));
}

export class SeededRng {
  private s: number;
  constructor(seed: number) {
    this.s = seed >>> 0 || 0x9e3779b9;
  }
  next(): number {
    this.s = (this.s + 0x6d2b79f5) >>> 0;
    let t = this.s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  int(n: number): number {
    return Math.floor(this.next() * n);
  }
  shuffle<T>(arr: T[]): T[] {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = this.int(i + 1);
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }
}

export interface ManagerVoyageState {
  id: ManagerId;
  status: ManagerStatus;
  /** Pay earned this voyage and not yet banked. Lost if the ship sinks with you aboard. */
  payK: number;
  lastChoice: Choice | null;
  /** What this voyage added to the career total (set when the manager's voyage ends). */
  bankedK: number;
  /** Turn on which the manager left, if they did. */
  leftOnTurn: number | null;
  /** Their Engineer votes that carried this voyage (for the port bonus). */
  fixesWon: number;
  /** The port bonus they were paid (0 unless they were aboard when she made port). */
  portBonusK: number;
}

export interface TurnRecord {
  turn: number;
  roomId: string;
  kind: CardKind;
  /** Chance, before the flip, that this card would be a burst. */
  burstOddsBefore: number;
  choices: Partial<Record<ManagerId, Choice>>;
  paidK: Partial<Record<ManagerId, number>>;
  /** For a burst: what each manager aboard lost. */
  lostK: Partial<Record<ManagerId, number>>;
  /** For a fresh leak: did the room vote to patch it (back in the deck) or fix it (gone)? */
  result: 'patched' | 'fixed' | 'burst' | 'unresolved';
  hullAfter: number;
  leavers: ManagerId[];
}

export interface ChoicePreview {
  patchK: number;
  fixK: number;
  leaveK: number;
}

export class Voyage {
  readonly number: number;
  readonly rng: SeededRng;
  readonly payMult: number;
  hull = TUNING.maxHull;
  bursts = 0;
  turn = 0;
  drawPile: string[] = [];
  patched = new Set<string>();
  /** Rooms whose vibe-coded leak was inherited from the last team (still in the deck, or since burst). */
  inherited = new Set<string>();
  /** Who voted Vibe on each leak now patched (none for an inherited one). */
  patchedBy: Record<string, ManagerId[]> = {};
  /** For the burst now showing: who vibe coded that leak (they lose burstBlameShare). */
  burstAuthors: ManagerId[] = [];
  rooms: Record<string, RoomState> = {};
  /** The managers on this voyage, in seat order: everyone, unless a smaller crew was named. */
  readonly crew: ManagerId[];
  /** Voyage state for each of the crew. */
  managers: Record<ManagerId, ManagerVoyageState>;
  current: { roomId: string; kind: CardKind } | null = null;
  outcome: VoyageOutcome | null = null;
  log: TurnRecord[] = [];
  /** What each manager aboard lost to the burst now showing (empty on a fresh leak). */
  burstLossK: Partial<Record<ManagerId, number>> = {};
  private pendingOdds = 0;

  constructor(seed: number, voyageNumber: number, crew: ManagerId[] = MANAGER_IDS) {
    this.number = voyageNumber;
    this.crew = [...crew];
    this.rng = new SeededRng(seed + voyageNumber * 7919);
    this.payMult = 1 + TUNING.voyagePayStep * (voyageNumber - 1);
    this.drawPile = this.rng.shuffle(ROOMS.map((r) => r.id));
    for (const r of ROOMS) this.rooms[r.id] = 'dry';
    const bag = (['S', 'M', 'L'] as const).flatMap((k) => Array.from({ length: TUNING.sizeMix[k] }, () => k));
    this.rng.shuffle(bag);
    ROOMS.forEach((r, i) => (this.sizes[r.id] = bag[i] ?? 'M'));
    if (this.crew.length >= TUNING.smallLateMinCrew) {
      // Small leaks come late: deal the sizes by deck position, small ones toward the back.
      const keyed = bag.map((z) => ({ z, k: (z === 'S' ? 1 : 0) + this.rng.next() * TUNING.smallLateNoise })).sort((a, b) => a.k - b.k);
      this.drawPile.forEach((id, i) => (this.sizes[id] = keyed[i]?.z ?? 'M'));
    }
    const legacy = TUNING.legacyPatches[Math.min(voyageNumber, TUNING.legacyPatches.length) - 1] ?? 0;
    const deeper = this.drawPile.slice(TUNING.inheritedSafeCards);
    for (const id of this.rng.shuffle(deeper).slice(0, legacy)) {
      this.patched.add(id);
      this.inherited.add(id);
      this.rooms[id] = 'patched';
    }
    this.managers = Object.fromEntries(
      this.crew.map((id) => [id, { id, status: 'aboard', payK: 0, lastChoice: null, bankedK: 0, leftOnTurn: null, fixesWon: 0, portBonusK: 0 }]),
    ) as Record<ManagerId, ManagerVoyageState>;
    this.flip();
  }

  get over(): boolean {
    return this.outcome !== null;
  }

  get aboard(): ManagerId[] {
    return this.crew.filter((id) => this.managers[id].status === 'aboard');
  }

  /** Pay multiplier: later voyages pay more, and so does every medium or large burst so far (Hazard Pay). */
  get hazardMult(): number {
    return this.payMult * (1 + TUNING.hazardPerBurst * (this.bursts - this.smallBursts));
  }

  /** Small leaks that have burst this voyage (they do not raise Hazard Pay). */
  smallBursts = 0;

  /** Patched leaks still waiting in the deck. */
  get patchedInDeck(): number {
    return this.drawPile.filter((id) => this.patched.has(id)).length;
  }

  /** Each room's leak size this voyage. */
  sizes: Record<string, LeakSize> = {};

  /** Hull points a burst in this room would take. */
  damageOf(roomId: string): number {
    return TUNING.sizeEffects[this.sizes[roomId]][2];
  }

  /** Hull points the vibe-coded leaks still in the deck would take between them. */
  get patchedDamageInDeck(): number {
    return this.drawPile.filter((id) => this.patched.has(id)).reduce((a, id) => a + this.damageOf(id), 0);
  }

  /** Chance the next flip is a burst, given the deck as it stands now. */
  get burstOdds(): number {
    return this.drawPile.length === 0 ? 0 : this.patchedInDeck / this.drawPile.length;
  }

  /** Chance the next flip is a burst that costs hull (a medium or large vibe-coded leak; small ones cost none). */
  get hullOdds(): number {
    const n = this.drawPile.length;
    return n === 0 ? 0 : this.drawPile.filter((id) => this.patched.has(id) && this.damageOf(id) > 0).length / n;
  }

  /** As hullOdds, if the leak now showing ends up patched or fixed. */
  hullOddsIfCurrent(result: 'patched' | 'fixed'): number {
    const hits = this.drawPile.filter((id) => this.patched.has(id) && this.damageOf(id) > 0).length;
    const extra = result === 'patched' ? 1 : 0;
    const hurts = extra && this.current && this.damageIfVibed > 0 ? 1 : 0;
    const size = this.drawPile.length + extra;
    return size === 0 ? 0 : (hits + hurts) / size;
  }

  /** Chance the next flip is a burst if the leak now showing ends up patched or fixed. */
  oddsIfCurrent(result: 'patched' | 'fixed'): number {
    const extra = result === 'patched' ? 1 : 0;
    const size = this.drawPile.length + extra;
    return size === 0 ? 0 : (this.patchedInDeck + extra) / size;
  }

  private round(k: number): number {
    return Math.round(k / 5) * 5;
  }

  preview(id: ManagerId): ChoicePreview {
    // A bigger leak pays more either way.
    const [vibeX, fixX] = this.current ? TUNING.sizeEffects[this.sizes[this.current.roomId]] : [1, 1];
    return {
      patchK: this.round(TUNING.patchPayK * vibeX * this.hazardMult),
      fixK: this.round((this.cleanStart ? TUNING.cleanFixPayK : TUNING.fixPayK) * fixX * this.hazardMult),
      leaveK: this.managers[id].payK,
    };
  }

  /** The voyage's one chopper: not here until a patch has burst, then waiting, then gone for good. */
  get chopper(): 'coming' | 'waiting' | 'gone' {
    if (this.log.some((r) => r.leavers.length > 0)) return 'gone';
    return this.bursts > 0 ? 'waiting' : 'coming';
  }

  /** Clean start: nobody has vibe coded this voyage yet, so Engineer pays cleanFixPayK. */
  get cleanStart(): boolean {
    return !this.log.some((r) => r.result === 'patched');
  }

  /**
   * Whether vibe coding the leak now showing would grow it a size: it would be the first vibe code
   * of the voyage at a table of firstVibeGrowsMinCrew or more, and the leak is not already large.
   */
  get growsIfVibed(): boolean {
    return (
      this.current?.kind === 'leak' &&
      this.crew.length >= TUNING.firstVibeGrowsMinCrew &&
      this.cleanStart &&
      this.sizes[this.current.roomId] !== 'L'
    );
  }

  /** The leak now showing's size if it is vibe coded (it may grow, see growsIfVibed). */
  get sizeIfVibed(): LeakSize {
    const z = this.current ? this.sizes[this.current.roomId] : 'M';
    return this.growsIfVibed ? upsized(z) : z;
  }

  /** Hull points the leak now showing would take if it is vibe coded and later bursts. */
  get damageIfVibed(): number {
    return TUNING.sizeEffects[this.sizeIfVibed][2];
  }

  /** The room whose leak grew when it was first vibe coded this voyage, if any. */
  grown: string | null = null;

  /** Whether anyone can resign now: only while the chopper is waiting. */
  get canResign(): boolean {
    return this.chopper === 'waiting';
  }

  /** What the port bonus would pay this manager if she made port now. */
  portBonusFor(id: ManagerId): number {
    return Math.round(TUNING.portBonusPerFixK * this.payMult * this.managers[id].fixesWon);
  }

  legalChoices(): Choice[] {
    if (this.over || !this.current) return [];
    const choices: Choice[] = this.current.kind === 'leak' ? ['patch', 'fix', 'leave'] : ['stay', 'leave'];
    return this.canResign ? choices : choices.filter((c) => c !== 'leave');
  }

  private blankRecord(roomId: string, kind: CardKind): TurnRecord {
    return {
      turn: this.turn,
      roomId,
      kind,
      burstOddsBefore: this.pendingOdds,
      choices: {},
      paidK: {},
      lostK: {},
      result: kind === 'burst' ? 'burst' : 'unresolved',
      hullAfter: this.hull,
      leavers: [],
    };
  }

  private flip(): void {
    if (this.drawPile.length === 0) {
      this.finish('port');
      return;
    }
    this.pendingOdds = this.burstOdds;
    const roomId = this.drawPile.shift()!;
    this.turn += 1;
    this.burstLossK = {};
    this.burstAuthors = [];
    if (!this.patched.has(roomId)) {
      this.rooms[roomId] = 'leaking';
      this.current = { roomId, kind: 'leak' };
      return;
    }
    this.patched.delete(roomId);
    this.rooms[roomId] = 'flooded';
    const small = this.sizes[roomId] === 'S';
    if (small) this.smallBursts += 1;
    this.hull -= this.damageOf(roomId);
    this.bursts += 1;
    this.current = { roomId, kind: 'burst' };
    if (this.hull <= 0) {
      this.log.push(this.blankRecord(roomId, 'burst'));
      this.finish('sunk');
      return;
    }
    const authors = this.patchedBy[roomId] ?? [];
    delete this.patchedBy[roomId];
    this.burstAuthors = authors;
    for (const id of this.aboard) {
      const m = this.managers[id];
      const share = small
        ? TUNING.smallBurstLoss
        : authors.includes(id) ? TUNING.burstBlameShare : TUNING.burstLossShare;
      const lost = this.round(m.payK * share);
      m.payK -= lost;
      this.burstLossK[id] = lost;
    }
  }

  /** Apply everyone's secret choice for the card now showing. Call advance() to flip the next one. */
  resolve(choices: Partial<Record<ManagerId, Choice>>): TurnRecord {
    if (this.over || !this.current) throw new Error('Voyage is over');
    const { roomId, kind } = this.current;
    const legal = this.legalChoices();
    const rec = this.blankRecord(roomId, kind);
    rec.lostK = { ...this.burstLossK };
    const aboard = this.aboard;
    for (const id of aboard) {
      let c = choices[id];
      if (!c || !legal.includes(c)) c = kind === 'leak' ? 'patch' : 'stay';
      rec.choices[id] = c;
      this.managers[id].lastChoice = c;
    }

    const pv = this.preview(aboard[0] ?? this.crew[0]);
    rec.leavers = aboard.filter((id) => rec.choices[id] === 'leave');
    for (const id of rec.leavers) {
      const m = this.managers[id];
      m.status = 'left';
      m.leftOnTurn = this.turn;
      m.bankedK = m.payK;
    }

    if (kind === 'leak') {
      const fixers = aboard.filter((id) => rec.choices[id] === 'fix');
      const patchers = aboard.filter((id) => rec.choices[id] === 'patch');
      if (patchers.length === 0 && fixers.length === 0) {
        // Everyone left with the leak open.
        this.rooms[roomId] = 'flooded';
      } else if (fixers.length >= patchers.length) {
        for (const id of fixers) {
          this.managers[id].fixesWon += 1;
          this.managers[id].payK += pv.fixK;
          rec.paidK[id] = pv.fixK;
        }
        for (const id of patchers) rec.paidK[id] = 0;
        this.rooms[roomId] = 'fixed';
        rec.result = 'fixed';
      } else {
        for (const id of patchers) {
          this.managers[id].payK += pv.patchK;
          rec.paidK[id] = pv.patchK;
        }
        for (const id of fixers) rec.paidK[id] = 0;
        if (this.growsIfVibed) {
          this.sizes[roomId] = upsized(this.sizes[roomId]);
          this.grown = roomId;
        }
        this.rooms[roomId] = 'patched';
        this.patched.add(roomId);
        this.patchedBy[roomId] = patchers;
        this.drawPile.splice(this.rng.int(this.drawPile.length + 1), 0, roomId);
        rec.result = 'patched';
      }
    }

    this.log.push(rec);
    this.current = null;
    if (this.aboard.length === 0) this.finish('abandoned');
    return rec;
  }

  /** Flip the next card once the last one has been resolved (and shown). */
  advance(): void {
    if (!this.over && !this.current) this.flip();
  }

  /** Resolve the card now showing and flip the next one in a single step. */
  play(choices: Partial<Record<ManagerId, Choice>>): TurnRecord {
    const rec = this.resolve(choices);
    this.advance();
    return rec;
  }

  private finish(outcome: VoyageOutcome): void {
    this.outcome = outcome;
    this.current = null;
    for (const id of this.aboard) {
      const m = this.managers[id];
      if (outcome === 'sunk') {
        m.status = 'sunk';
        m.bankedK = 0;
      } else {
        m.status = 'port';
        if (outcome === 'port') {
          m.portBonusK = this.portBonusFor(id);
          m.payK += m.portBonusK;
        }
        m.bankedK = m.payK;
      }
    }
  }
}

/** A five-voyage career: richest manager at the end wins. */
export class Career {
  readonly seed: number;
  voyageNumber = 0;
  /** The managers in this career, in seat order: everyone, unless a smaller crew was named. */
  readonly crew: ManagerId[];
  /** Career earnings for each of the crew. */
  totals: Record<ManagerId, number>;
  history: { number: number; outcome: VoyageOutcome; bankedK: Record<ManagerId, number> }[] = [];

  constructor(seed: number, crew: ManagerId[] = MANAGER_IDS) {
    this.seed = seed >>> 0;
    this.crew = [...crew];
    this.totals = Object.fromEntries(this.crew.map((id) => [id, 0])) as Record<ManagerId, number>;
  }

  get finished(): boolean {
    return this.history.length >= TUNING.voyages;
  }

  nextVoyage(): Voyage {
    this.voyageNumber += 1;
    return new Voyage(this.seed, this.voyageNumber, this.crew);
  }

  record(v: Voyage): void {
    if (!v.outcome) throw new Error('Voyage is not over');
    const bankedK = {} as Record<ManagerId, number>;
    for (const id of this.crew) {
      bankedK[id] = v.managers[id].bankedK;
      this.totals[id] += bankedK[id];
    }
    this.history.push({ number: v.number, outcome: v.outcome, bankedK });
  }

  /** Managers from richest to poorest; ties keep seat order. */
  ranking(): ManagerId[] {
    return [...this.crew].sort((a, b) => this.totals[b] - this.totals[a]);
  }
}
