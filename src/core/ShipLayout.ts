/**
 * 12-compartment ship layout (3 columns x 4 decks) and the room graph used for
 * Move Point pathfinding. Pure data + helpers: no simulation state lives here.
 *
 *   Deck 4:  Recruiter Lounge | Bridge     | Helipad
 *   Deck 3:  Promenade        | AI Lounge  | Comms Room
 *   Deck 2:  Server Room      | Galley     | Platform
 *   Deck 1:  Infra Engine     | Bilge Pump | Cargo Hold
 *
 *   West ladder   (col 0): decks 1-4  - the reliable spine, far from the Helipad.
 *   Center ladder (col 1): decks 1-3  - does NOT reach the Bridge.
 *   East ladder   (col 2): decks 2-4  - does NOT reach the Cargo Hold.
 */

export type ShipCol = 0 | 1 | 2;

export type StationKind =
  | 'recruiter_call'
  | 'captains_log'
  | 'stake_seat'
  | 'stage_demo'
  | 'ai_demo'
  | 'reassign'
  | 'remote_hotfix'
  | 'double_shot'
  | 'harden'
  | 'deep_fix'
  | 'run_pump'
  | 'cargo_crates';

export interface RoomDef {
  id: string;
  name: string;
  shortName: string;
  systemName: string;
  deck: number;
  col: ShipCol;
  stationKind: StationKind;
}

export type RoomEdgeKind = 'door' | 'ladder';

/** Undirected connection. For ladders `fromRoom` is always the LOWER room. */
export interface RoomEdge {
  kind: RoomEdgeKind;
  fromRoom: string;
  toRoom: string;
  /** World X of the doorway or ladder shaft. */
  x: number;
  /** Ladder column (ladders only). */
  col?: ShipCol;
  /** Lower deck of a ladder segment (ladders only). */
  lowDeck?: number;
}

export interface LadderShaft {
  col: ShipCol;
  x: number;
  bottomDeck: number;
  topDeck: number;
}

export const SHIP_DECKS = 4;
export const SHIP_COLS = 3;
export const TOP_DECK = SHIP_DECKS;

// ---- World geometry (world px) ----
export const SHIP_LEFT_X = 120;
export const SHIP_TOP_Y = 82;
export const ROOM_W = 248;
export const ROOM_H = 116;
export const ROOM_GAP = 8;
export const SHIP_RIGHT_X = SHIP_LEFT_X + SHIP_COLS * ROOM_W + (SHIP_COLS - 1) * ROOM_GAP; // 880
export const SHIP_BOTTOM_Y = SHIP_TOP_Y + SHIP_DECKS * ROOM_H + (SHIP_DECKS - 1) * ROOM_GAP; // 570

export function roomXForCol(col: number): number {
  return SHIP_LEFT_X + col * (ROOM_W + ROOM_GAP);
}

export function roomYForDeck(deck: number): number {
  return SHIP_TOP_Y + (SHIP_DECKS - deck) * (ROOM_H + ROOM_GAP);
}

export function colForX(x: number): ShipCol {
  const raw = Math.floor((x - SHIP_LEFT_X + ROOM_GAP / 2) / (ROOM_W + ROOM_GAP));
  return Math.max(0, Math.min(SHIP_COLS - 1, raw)) as ShipCol;
}

/** Ladder shaft X per column (inside that column's rooms). */
export const LADDER_X: Record<ShipCol, number> = { 0: 330, 1: 500, 2: 670 };

/** Doorway X between col c and col c+1. */
export const DOOR_X: [number, number] = [
  roomXForCol(0) + ROOM_W + ROOM_GAP / 2, // 372
  roomXForCol(1) + ROOM_W + ROOM_GAP / 2, // 628
];

export const LADDER_SHAFTS: LadderShaft[] = [
  { col: 0, x: LADDER_X[0], bottomDeck: 1, topDeck: 4 },
  { col: 1, x: LADDER_X[1], bottomDeck: 1, topDeck: 3 },
  { col: 2, x: LADDER_X[2], bottomDeck: 2, topDeck: 4 },
];

export const ROOM_DEFS: RoomDef[] = [
  // Deck 4 (top deck: never floods)
  { id: 'recruiter_lounge', name: 'Rooftop Recruiter Lounge', shortName: 'Recruiter Lounge', systemName: 'Recruiter Call', deck: 4, col: 0, stationKind: 'recruiter_call' },
  { id: 'bridge', name: 'Navigation Bridge', shortName: 'Bridge', systemName: "Captain's Log", deck: 4, col: 1, stationKind: 'captains_log' },
  { id: 'helipad', name: 'Executive Helipad', shortName: 'Helipad', systemName: 'Highest $TC Wins Seat', deck: 4, col: 2, stationKind: 'stake_seat' },
  // Deck 3
  { id: 'promenade', name: 'Frontend Promenade', shortName: 'Promenade', systemName: 'Stage Demo', deck: 3, col: 0, stationKind: 'stage_demo' },
  { id: 'lounge', name: 'AI Product Lounge', shortName: 'AI Lounge', systemName: 'AI Demo', deck: 3, col: 1, stationKind: 'ai_demo' },
  { id: 'comms', name: 'Comms Room', shortName: 'Comms Room', systemName: 'Git Blame / Reassign', deck: 3, col: 2, stationKind: 'reassign' },
  // Deck 2
  { id: 'server', name: 'Server Room', shortName: 'Server Room', systemName: 'Remote Hotfix', deck: 2, col: 0, stationKind: 'remote_hotfix' },
  { id: 'galley', name: 'Espresso Galley', shortName: 'Galley', systemName: 'Double Shot', deck: 2, col: 1, stationKind: 'double_shot' },
  { id: 'platform', name: 'Core Platform Deck', shortName: 'Platform', systemName: 'Harden', deck: 2, col: 2, stationKind: 'harden' },
  // Deck 1
  { id: 'infra', name: 'Infra Engine Room', shortName: 'Infra Engine', systemName: 'Deep Fix', deck: 1, col: 0, stationKind: 'deep_fix' },
  { id: 'bilge', name: 'Bilge Pump Room', shortName: 'Bilge Pump', systemName: 'Run Pump', deck: 1, col: 1, stationKind: 'run_pump' },
  { id: 'cargo', name: 'Cargo Hold', shortName: 'Cargo Hold', systemName: 'Loot Crates', deck: 1, col: 2, stationKind: 'cargo_crates' },
];

export const ROOM_DEF_BY_ID: Record<string, RoomDef> = Object.fromEntries(
  ROOM_DEFS.map((d) => [d.id, d]),
);

function roomIdAt(deck: number, col: number): string | undefined {
  return ROOM_DEFS.find((d) => d.deck === deck && d.col === col)?.id;
}

function buildEdges(): RoomEdge[] {
  const edges: RoomEdge[] = [];
  // Doors: every pair of side-by-side rooms on the same deck.
  for (let deck = 1; deck <= SHIP_DECKS; deck++) {
    for (let col = 0; col < SHIP_COLS - 1; col++) {
      const a = roomIdAt(deck, col);
      const b = roomIdAt(deck, col + 1);
      if (a && b) edges.push({ kind: 'door', fromRoom: a, toRoom: b, x: DOOR_X[col] });
    }
  }
  // Ladders: one edge per deck-to-deck segment of each shaft.
  for (const shaft of LADDER_SHAFTS) {
    for (let low = shaft.bottomDeck; low < shaft.topDeck; low++) {
      const a = roomIdAt(low, shaft.col);
      const b = roomIdAt(low + 1, shaft.col);
      if (a && b) {
        edges.push({ kind: 'ladder', fromRoom: a, toRoom: b, x: shaft.x, col: shaft.col, lowDeck: low });
      }
    }
  }
  return edges;
}

export const ROOM_EDGES: RoomEdge[] = buildEdges();

/** Does a ladder segment exist in `col` between `lowDeck` and `lowDeck + 1`? */
export function ladderExists(col: number, lowDeck: number): boolean {
  return LADDER_SHAFTS.some((s) => s.col === col && lowDeck >= s.bottomDeck && lowDeck < s.topDeck);
}

/** Nearest valid ladder segment in `col` to the requested `lowDeck` (or null if the column has none). */
export function clampLadderLowDeck(col: number, lowDeck: number): number | null {
  const shaft = LADDER_SHAFTS.find((s) => s.col === col);
  if (!shaft) return null;
  return Math.max(shaft.bottomDeck, Math.min(shaft.topDeck - 1, lowDeck));
}

export interface RoomNeighbor {
  roomId: string;
  edge: RoomEdge;
  /** 'door' | 'ladder_up' | 'ladder_down' as travelled FROM the queried room. */
  travel: 'door' | 'ladder_up' | 'ladder_down';
}

const NEIGHBOR_CACHE: Record<string, RoomNeighbor[]> = {};
for (const def of ROOM_DEFS) NEIGHBOR_CACHE[def.id] = [];
for (const edge of ROOM_EDGES) {
  if (edge.kind === 'door') {
    NEIGHBOR_CACHE[edge.fromRoom].push({ roomId: edge.toRoom, edge, travel: 'door' });
    NEIGHBOR_CACHE[edge.toRoom].push({ roomId: edge.fromRoom, edge, travel: 'door' });
  } else {
    NEIGHBOR_CACHE[edge.fromRoom].push({ roomId: edge.toRoom, edge, travel: 'ladder_up' });
    NEIGHBOR_CACHE[edge.toRoom].push({ roomId: edge.fromRoom, edge, travel: 'ladder_down' });
  }
}

export function getRoomNeighbors(roomId: string): RoomNeighbor[] {
  return NEIGHBOR_CACHE[roomId] ?? [];
}

// ---- Movement rule constants ----
export const MP_PER_TURN = 4;
export const AP_PER_TURN = 2;
export const MP_COST_DOOR = 1;
export const MP_COST_LADDER_UP = 2;
export const MP_COST_LADDER_DOWN = 1;
export const HUSTLE_MP = 2;
export const DOUBLE_SHOT_MP = 3;
/** Extra MP to wade into a room, indexed by its water level (0-4). Level 4 can only be a destination. */
export const WADE_MP_BY_WATER = [0, 0, 1, 2, 3] as const;
