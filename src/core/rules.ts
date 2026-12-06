/**
 * Patch / Fix / Leave: the whole rule set, with no rendering.
 *
 * The code keeps its own names for the votes. Players see them as:
 *   patch → Vibe   ·   fix → Engineer   ·   leave → Resign   (stay → Stay, after a burst)
 *
 * Four, six or all eight managers sail together and vote on every leak.
 *
 * One voyage:
 *  - A deck holds one leak card per room. Each turn the top card flips.
 *  - Fresh leak: everyone aboard secretly picks Patch, Fix or Leave.
 *      Patch  pays well, but the card is shuffled back into the deck.
 *      Fix    pays less, and the card is gone for good.
 *      Leave  banks your voyage pay and takes you off the ship.
 *    The majority decides what happens to the leak, and only the winning side is paid.
 *    A tie goes to the fix.
 *  - A patched leak that flips again bursts: the room floods, the hull loses a point and
 *    everyone aboard loses part of their unbanked pay. They then pick Stay or Leave.
 *  - Hull at zero sinks the ship: everyone still aboard loses their voyage pay.
 *  - An empty deck means the ship makes port: everyone aboard banks their pay.
 */

export type ManagerId = 'justin' | 'brian' | 'michael' | 'travis' | 'tim' | 'girish' | 'jj' | 'evan';
/** Everyone aboard, in seat order. */
export const MANAGER_IDS: ManagerId[] = ['justin', 'brian', 'michael', 'travis', 'tim', 'girish', 'jj', 'evan'];

export type Choice = 'patch' | 'fix' | 'leave' | 'stay';
export type RoomState = 'dry' | 'leaking' | 'patched' | 'fixed' | 'flooded';
export type ManagerStatus = 'aboard' | 'left' | 'sunk' | 'port';
export type VoyageOutcome = 'port' | 'sunk' | 'abandoned';
export type CardKind = 'leak' | 'burst';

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
  /** Hazard Pay: everything pays this much more per burst so far. */
  hazardPerBurst: 0.3,
  /** Share of unbanked voyage pay everyone aboard loses when a patch bursts. */
  burstLossShare: 0.4,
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
    const legacy = TUNING.legacyPatches[Math.min(voyageNumber, TUNING.legacyPatches.length) - 1] ?? 0;
    const deeper = this.drawPile.slice(TUNING.inheritedSafeCards);
    for (const id of this.rng.shuffle(deeper).slice(0, legacy)) {
      this.patched.add(id);
      this.inherited.add(id);
      this.rooms[id] = 'patched';
    }
    this.managers = Object.fromEntries(
      this.crew.map((id) => [id, { id, status: 'aboard', payK: 0, lastChoice: null, bankedK: 0, leftOnTurn: null }]),
    ) as Record<ManagerId, ManagerVoyageState>;
    this.flip();
  }

  get over(): boolean {
    return this.outcome !== null;
  }

  get aboard(): ManagerId[] {
    return this.crew.filter((id) => this.managers[id].status === 'aboard');
  }

  /** Pay multiplier: later voyages pay more, and so does every burst so far (Hazard Pay). */
  get hazardMult(): number {
    return this.payMult * (1 + TUNING.hazardPerBurst * this.bursts);
  }

  /** Patched leaks still waiting in the deck. */
  get patchedInDeck(): number {
    return this.drawPile.filter((id) => this.patched.has(id)).length;
  }

  /** Chance the next flip is a burst, given the deck as it stands now. */
  get burstOdds(): number {
    return this.drawPile.length === 0 ? 0 : this.patchedInDeck / this.drawPile.length;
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
    return {
      patchK: this.round(TUNING.patchPayK * this.hazardMult),
      fixK: this.round(TUNING.fixPayK * this.hazardMult),
      leaveK: this.managers[id].payK,
    };
  }

  legalChoices(): Choice[] {
    if (this.over || !this.current) return [];
    return this.current.kind === 'leak' ? ['patch', 'fix', 'leave'] : ['stay', 'leave'];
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
    if (!this.patched.has(roomId)) {
      this.rooms[roomId] = 'leaking';
      this.current = { roomId, kind: 'leak' };
      return;
    }
    this.patched.delete(roomId);
    this.rooms[roomId] = 'flooded';
    this.hull -= 1;
    this.bursts += 1;
    this.current = { roomId, kind: 'burst' };
    if (this.hull <= 0) {
      this.log.push(this.blankRecord(roomId, 'burst'));
      this.finish('sunk');
      return;
    }
    for (const id of this.aboard) {
      const m = this.managers[id];
      const lost = this.round(m.payK * TUNING.burstLossShare);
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
        this.rooms[roomId] = 'patched';
        this.patched.add(roomId);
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
