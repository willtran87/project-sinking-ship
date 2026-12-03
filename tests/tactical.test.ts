import { describe, expect, it } from 'vitest';
import { DECK_CARD_CATALOG } from '../src/content/satire';
import { GameSimulation } from '../src/core/GameSimulation';
import { RivalAIController } from '../src/core/RivalAI';
import {
  AP_PER_TURN,
  DOUBLE_SHOT_MP,
  HUSTLE_MP,
  MP_PER_TURN,
  ROOM_DEFS,
  ROOM_EDGES,
} from '../src/core/ShipLayout';
import { ManagerId, SimAnimEvent } from '../src/core/types';

function freshSim(seed = 1234, playerId: ManagerId = 'justin'): GameSimulation {
  const sim = new GameSimulation({ shipIndex: 0, playerId, seed });
  // A dry, calm ship so path costs are the pure door/ladder numbers.
  for (const r of sim.rooms) {
    r.water = 0;
    r.crisis = null;
    r.forecastCrisis = null;
    r.deepForecast = null;
    r.lootCrate = null;
  }
  return sim;
}

function place(sim: GameSimulation, id: ManagerId, roomId: string): void {
  sim.teleportManager(id, roomId);
}

const cost = (sim: GameSimulation, to: string) => sim.findShortestPath(sim.playerId, to).mpCost;

describe('12-compartment ship layout', () => {
  it('builds 12 rooms in a 3x4 grid with the three partial ladders', () => {
    const sim = freshSim();
    expect(sim.rooms.length).toBe(12);
    expect(ROOM_DEFS.length).toBe(12);
    expect(sim.maxDeck).toBe(4);
    expect(sim.getWorkingRooms().length).toBe(9);
    for (let deck = 1; deck <= 4; deck++) {
      expect(sim.rooms.filter((r) => r.deck === deck).map((r) => r.col).sort()).toEqual([0, 1, 2]);
    }
    // 8 doors + west ladder (3 segments) + center ladder (2) + east ladder (2).
    expect(ROOM_EDGES.filter((e) => e.kind === 'door').length).toBe(8);
    const ladders = ROOM_EDGES.filter((e) => e.kind === 'ladder');
    expect(ladders.filter((e) => e.col === 0).length).toBe(3);
    expect(ladders.filter((e) => e.col === 1).length).toBe(2);
    expect(ladders.filter((e) => e.col === 2).length).toBe(2);
    // Center ladder never reaches the Bridge; east ladder never reaches the Cargo Hold.
    expect(ladders.some((e) => e.toRoom === 'bridge' || e.fromRoom === 'bridge')).toBe(false);
    expect(ladders.some((e) => e.toRoom === 'cargo' || e.fromRoom === 'cargo')).toBe(false);
    // Every manager owns exactly one home room.
    for (const id of sim.activeManagerIds) {
      expect(sim.getManagerOwnedRooms(id).length).toBe(1);
    }
  });
});

describe('Move Point pathfinding', () => {
  it('matches the design-doc distances from the Server Room', () => {
    const sim = freshSim();
    place(sim, sim.playerId, 'server');
    expect(cost(sim, 'galley')).toBe(1); // door
    expect(cost(sim, 'lounge')).toBe(3); // door, then up the center ladder
    expect(cost(sim, 'recruiter_lounge')).toBe(4); // up two decks on the west ladder
    expect(cost(sim, 'helipad')).toBe(6); // door, door, up two decks on the east ladder
    expect(cost(sim, 'helipad')).toBeGreaterThan(MP_PER_TURN);
  });

  it('charges 1 per door, 2 per ladder up and 1 per ladder down', () => {
    const sim = freshSim();
    place(sim, sim.playerId, 'promenade');
    expect(cost(sim, 'lounge')).toBe(1);
    expect(cost(sim, 'recruiter_lounge')).toBe(2);
    expect(cost(sim, 'server')).toBe(1);
    expect(cost(sim, 'infra')).toBe(2);
    const path = sim.findShortestPath(sim.playerId, 'infra');
    expect(path.segments.map((s) => s.travel)).toEqual(['ladder_down', 'ladder_down']);
    expect(path.segments.reduce((sum, s) => sum + s.mpCost, 0)).toBe(path.mpCost);
    // The Bridge is only reachable through a door on Deck 4.
    place(sim, sim.playerId, 'lounge');
    expect(cost(sim, 'bridge')).toBe(4); // door + ladder up + door (either side)
  });

  it('adds wading costs and treats submerged rooms as destinations only', () => {
    const sim = freshSim();
    place(sim, sim.playerId, 'server');
    sim.getRoom('galley')!.water = 2;
    expect(cost(sim, 'galley')).toBe(2);
    sim.getRoom('galley')!.water = 3;
    expect(cost(sim, 'galley')).toBe(3);

    // Submerged Galley: you can wade in (+3) but nothing routes THROUGH it.
    sim.getRoom('galley')!.water = 4;
    expect(cost(sim, 'galley')).toBe(4);
    const toPlatform = sim.findShortestPath(sim.playerId, 'platform');
    expect(toPlatform.segments.some((s) => s.toRoomId === 'galley' && s.fromRoomId === 'server')).toBe(false);
    expect(toPlatform.mpCost).toBeGreaterThan(2);
  });

  it('makes pulled shutters impassable unless a Skeleton Key is active', () => {
    const sim = freshSim();
    place(sim, sim.playerId, 'comms');
    expect(cost(sim, 'helipad')).toBe(2);
    sim.shutters.push({ col: 2, betweenDeckLow: 3, turnsLeft: 2, pulledBy: 'brian' });
    // Detour: Comms -> AI Lounge -> Promenade -> west ladder -> Recruiter -> Bridge -> Helipad.
    expect(cost(sim, 'helipad')).toBe(6);
    sim.player.skeletonKeyActive = true;
    expect(cost(sim, 'helipad')).toBe(2);
    sim.player.skeletonKeyActive = false;

    // Fire Pole: sliding down costs nothing.
    place(sim, sim.playerId, 'recruiter_lounge');
    expect(cost(sim, 'infra')).toBe(3);
    sim.player.firePoleActive = true;
    expect(cost(sim, 'infra')).toBe(0);
  });

  it('reports the reachable set for the move-range overlay', () => {
    const sim = freshSim();
    place(sim, sim.playerId, 'server');
    sim.player.mp = MP_PER_TURN;
    sim.player.ap = AP_PER_TURN;
    const reach = sim.getReachableRooms(sim.playerId);
    const byId = Object.fromEntries(reach.map((r) => [r.roomId, r]));
    expect(byId.galley.inBudget).toBe(true);
    expect(byId.recruiter_lounge.inBudget).toBe(true);
    expect(byId.helipad.inBudget).toBe(false);
    expect(byId.helipad.needsHustle).toBe(true);
    expect(byId.helipad.hustlesNeeded).toBe(1);
    expect(byId.server).toBeUndefined();
    for (const r of reach) {
      expect(r.mpCost).toBe(sim.findShortestPath(sim.playerId, r.roomId).mpCost);
    }
    // A tighter explicit budget shrinks the in-budget set.
    const tight = sim.getReachableRooms(sim.playerId, 1).filter((r) => r.inBudget).map((r) => r.roomId);
    expect(tight.sort()).toEqual(['galley', 'infra']);
  });
});

describe('Moving, Hustle and undo', () => {
  it('spends MP (never AP) to walk, supports partial moves, and Hustle converts 1 AP to 2 MP', () => {
    const sim = freshSim();
    place(sim, sim.playerId, 'server');
    sim.lockSprintUndoBaseline();
    const p = sim.player;
    expect(p.mp).toBe(MP_PER_TURN);
    expect(p.ap).toBe(AP_PER_TURN);

    const ev = sim.movePlayerToRoom('galley');
    expect(ev.some((e) => e.type === 'move_step')).toBe(true);
    expect(p.roomId).toBe('galley');
    expect(p.mp).toBe(MP_PER_TURN - 1);
    expect(p.ap).toBe(AP_PER_TURN);

    // Helipad is 5 MP from the Galley; with 3 MP the player walks as far as they can.
    sim.movePlayerToRoom('helipad');
    expect(p.roomId).toBe('comms');
    expect(p.mp).toBe(0);

    expect(sim.hustle().length).toBeGreaterThan(0);
    expect(p.ap).toBe(AP_PER_TURN - 1);
    expect(p.mp).toBe(HUSTLE_MP);
    sim.movePlayerToRoom('helipad');
    expect(p.roomId).toBe('helipad');
    expect(p.mp).toBe(0);

    // Moves and Hustle undo one step at a time, all the way back.
    expect(sim.undoLastStep()).toBe(true);
    expect(p).not.toBe(sim.player); // snapshot restore replaces manager objects
    expect(sim.player.roomId).toBe('comms');
    expect(sim.undoLastStep()).toBe(true);
    expect(sim.player.ap).toBe(AP_PER_TURN);
    expect(sim.resetCurrentSprint()).toBe(true);
    expect(sim.player.roomId).toBe('server');
    expect(sim.player.mp).toBe(MP_PER_TURN);
  });

  it('locks in earlier moves once an action is taken', () => {
    const sim = freshSim();
    place(sim, sim.playerId, 'server');
    sim.lockSprintUndoBaseline();
    sim.movePlayerToRoom('promenade');
    expect(sim.canUndo).toBe(true);
    expect(sim.useRoomStation('promenade').length).toBeGreaterThan(0);
    expect(sim.canUndo).toBe(false);
    expect(sim.player.ap).toBe(AP_PER_TURN - 1);
    // Later moves are undoable again, but only back to the action.
    sim.movePlayerToRoom('lounge');
    expect(sim.undoLastStep()).toBe(true);
    expect(sim.player.roomId).toBe('promenade');
    expect(sim.canUndo).toBe(false);
  });

  it('refreshes MP and AP every turn and loses unused MP', () => {
    const sim = freshSim();
    sim.rivalAutoplayEnabled = false;
    sim.hustle();
    expect(sim.player.mp).toBe(MP_PER_TURN + HUSTLE_MP);
    sim.endPlayerTurn();
    expect(sim.round).toBe(2);
    expect(sim.isPlayerTurn).toBe(true);
    expect(sim.player.mp).toBe(MP_PER_TURN);
    expect(sim.player.ap).toBe(AP_PER_TURN);
  });

  it('Galley Double Shot trades 1 AP for 3 MP once per turn', () => {
    const sim = freshSim();
    place(sim, sim.playerId, 'galley');
    sim.lockSprintUndoBaseline();
    expect(sim.useRoomStation('galley').length).toBeGreaterThan(0);
    expect(sim.player.mp).toBe(MP_PER_TURN + DOUBLE_SHOT_MP);
    expect(sim.player.ap).toBe(AP_PER_TURN - 1);
    expect(sim.useRoomStation('galley').length).toBe(0);
  });
});

describe('Cards: printed AP cost and range tags', () => {
  it('prints a range on every card and never changes AP cost with distance', () => {
    const sim = freshSim();
    for (const def of Object.values(DECK_CARD_CATALOG)) {
      expect(['onsite', 'reach1', 'remote']).toContain(def.range);
      expect(sim.getCardApCostForRoom(def.id, 'helipad')).toBe(def.apCost);
      expect(sim.getCardApCostForRoom(def.id, sim.player.roomId)).toBe(def.apCost);
    }
    for (const id of ['fire_pole', 'sprint_dash', 'skeleton_key', 'calendar_hijack'] as const) {
      expect(DECK_CARD_CATALOG[id]).toBeDefined();
    }
  });

  it('separates playable-now rooms from rooms playable after moving', () => {
    const sim = freshSim();
    place(sim, sim.playerId, 'server');
    sim.getRoom('server')!.water = 2;
    sim.getRoom('promenade')!.water = 2;
    sim.getRoom('comms')!.water = 2;

    // ON-SITE: only the room you stand in is playable now; nearby ones need MP.
    const onsite = sim.getCardRoomPreviews('root_cause_patch');
    expect(onsite.server.valid).toBe(true);
    expect(onsite.server.mpCost).toBe(0);
    expect(onsite.promenade.valid).toBe(false);
    expect(onsite.promenade.validAfterMove).toBe(true);
    expect(onsite.promenade.mpCost).toBe(3); // ladder up 2 + wading 1
    expect(onsite.comms.legalTarget).toBe(true);
    expect(onsite.comms.validAfterMove).toBe(false); // too far for 4 MP
    expect(onsite.comms.totalApCost).toBe(1);

    // REACH 1: the room next door (through a door or ladder) is playable from here.
    const reach = sim.getCardRoomPreviews('bilge_overdrive');
    expect(reach.promenade.valid).toBe(true);
    expect(reach.comms.valid).toBe(false);

    // REMOTE: works from anywhere.
    const remote = sim.getCardRoomPreviews('calendar_blockade');
    expect(remote.comms.valid).toBe(true);
    expect(remote.comms.mpCost).toBe(0);
    // ...but only where a ladder actually goes up.
    expect(remote.cargo.legalTarget).toBe(false);
  });

  it('walks into range (spending MP) before an on-site card resolves', () => {
    const sim = freshSim();
    place(sim, sim.playerId, 'server');
    sim.getRoom('galley')!.water = 1;
    sim.playerHand[0] = { uid: 'test_card', cardId: 'root_cause_patch', played: false };
    const events = sim.playHandCard('test_card', 'galley');
    expect(events.some((e) => e.type === 'move_step')).toBe(true);
    expect(sim.player.roomId).toBe('galley');
    expect(sim.player.mp).toBe(MP_PER_TURN - 1);
    expect(sim.player.ap).toBe(AP_PER_TURN - 1);
    expect(sim.getRoom('galley')!.patchState).toBe('reinforced');
  });

  it('resolves the movement cards', () => {
    const sim = freshSim();
    place(sim, sim.playerId, 'recruiter_lounge');
    sim.playerHand = [
      { uid: 'c1', cardId: 'sprint_dash', played: false },
      { uid: 'c2', cardId: 'fire_pole', played: false },
      { uid: 'c3', cardId: 'calendar_hijack', played: false },
    ];
    sim.playHandCard('c1', sim.player.roomId);
    expect(sim.player.mp).toBe(MP_PER_TURN + 3);
    expect(sim.player.ap).toBe(AP_PER_TURN);
    sim.playHandCard('c2', sim.player.roomId);
    expect(sim.findShortestPath(sim.playerId, 'infra').mpCost).toBe(0);
    sim.playHandCard('c3', sim.player.roomId);
    expect(sim.player.ap).toBe(AP_PER_TURN - 1);
    expect(sim.previewNextRoundOrder()[0]).toBe(sim.playerId);
  });
});

describe('Initiative and dedicated turns', () => {
  it('opens Round 1 in seat order, then orders lowest $TC first', () => {
    const sim = freshSim(77, 'justin');
    sim.rivalAutoplayEnabled = false;
    expect(sim.round).toBe(1);
    expect(sim.turnOrder[0]).toBe('justin');
    expect(sim.isPlayerTurn).toBe(true);
    expect(sim.turnOrder.length).toBe(4);

    sim.managers.justin.baseOfferK = 900;
    sim.managers.brian.baseOfferK = 300;
    sim.managers.michael.baseOfferK = 700;
    sim.managers.travis.baseOfferK = 500;
    const events = sim.endPlayerTurn();
    expect(sim.round).toBe(2);
    expect(sim.turnOrder).toEqual(['brian', 'travis', 'michael', 'justin']);
    expect(sim.isPlayerTurn).toBe(true);

    // The event stream is ordered: rivals of round 1, ship phase, round start, rivals, then the player.
    const kinds = events.map((e) => e.type);
    expect(kinds.indexOf('ship_phase_start')).toBeGreaterThan(-1);
    expect(kinds.indexOf('round_start')).toBeGreaterThan(kinds.indexOf('ship_phase_start'));
    const last = events[events.length - 1];
    expect(last.type === 'turn_start' && last.isPlayer).toBe(true);
  });

  it('rotates ties through the seats each round', () => {
    const sim = freshSim(78, 'justin');
    sim.rivalAutoplayEnabled = false;
    const seats = [...sim.activeManagerIds];
    const firsts: ManagerId[] = [];
    for (let i = 0; i < 4; i++) {
      for (const id of seats) sim.managers[id].baseOfferK = 400;
      for (const r of sim.rooms) {
        r.water = 0;
        r.crisis = null;
      }
      sim.endPlayerTurn();
      firsts.push(sim.turnOrder[0]);
    }
    expect(new Set(firsts).size).toBe(4);
  });

  it("lets the Captain's Log and Calendar Hijack jump the queue", () => {
    const sim = freshSim(79, 'justin');
    sim.rivalAutoplayEnabled = false;
    sim.managers.justin.baseOfferK = 2000; // the leader would normally act last
    place(sim, 'justin', 'bridge');
    sim.getRoom('promenade')!.deepForecast = 'sev1_leak';
    expect(sim.getVisibleForecasts().some((f) => f.roundsAway === 2)).toBe(false);
    expect(sim.useRoomStation('bridge').length).toBeGreaterThan(0);
    expect(sim.getVisibleForecasts().some((f) => f.roomId === 'promenade' && f.roundsAway === 2)).toBe(true);
    expect(sim.canUndo).toBe(false); // revealing the forecast is not undoable
    sim.endPlayerTurn();
    expect(sim.turnOrder[0]).toBe('justin');
    // The claim lasts one round only.
    sim.endPlayerTurn();
    expect(sim.turnOrder[sim.turnOrder.length - 1]).toBe('justin');
  });

  it('plays rival turns one at a time, each bracketed by turn_start / turn_end with a log line', () => {
    const sim = new GameSimulation({ shipIndex: 0, playerId: 'justin', seed: 4242 });
    const events = sim.endPlayerTurn();
    const starts = events.filter((e) => e.type === 'turn_start' && !e.isPlayer);
    const ends = events.filter((e) => e.type === 'turn_end' && e.managerId !== 'justin');
    expect(starts.length).toBeGreaterThanOrEqual(3);
    expect(ends.length).toBe(starts.length);
    for (const e of ends) {
      expect(e.type === 'turn_end' && typeof e.logText === 'string' && e.logText.length > 0).toBe(true);
    }
    expect(sim.turnLog.length).toBeGreaterThan(0);

    // Between a rival's turn_start and turn_end, only that rival walks.
    let active: ManagerId | null = null;
    for (const e of events) {
      if (e.type === 'turn_start') active = e.managerId;
      else if (e.type === 'turn_end') active = null;
      else if (e.type === 'move_step') expect(e.actorId).toBe(active);
    }
  });
});

describe('Contested objectives', () => {
  it('gives once-per-round stations to whoever acts first', () => {
    const sim = freshSim(90, 'justin');
    sim.rivalAutoplayEnabled = false;
    place(sim, 'justin', 'recruiter_lounge');
    place(sim, 'brian', 'recruiter_lounge');
    expect(sim.getStationInfo('recruiter_lounge', 'brian')!.legal).toBe(true);
    expect(sim.useRoomStation('recruiter_lounge').length).toBeGreaterThan(0);
    expect(sim.player.badges.network).toBe(true);
    expect(sim.stationClaims.recruiter_lounge).toBe('justin');

    const forBrian = sim.getStationInfo('recruiter_lounge', 'brian')!;
    expect(forBrian.legal).toBe(false);
    expect(forBrian.claimedBy).toBe('justin');
    sim.managers.brian.ap = AP_PER_TURN;
    expect(sim.executeStation('brian', 'recruiter_lounge').length).toBe(0);
    // And the player cannot double-dip either.
    expect(sim.useRoomStation('recruiter_lounge').length).toBe(0);

    sim.endPlayerTurn();
    expect(sim.stationClaims.recruiter_lounge).toBeUndefined();
    expect(sim.getStationInfo('recruiter_lounge', 'brian')!.legal).toBe(true);
  });

  it('re-routes a rival whose announced target was taken', () => {
    const sim = freshSim(91, 'justin');
    place(sim, 'justin', 'lounge');
    const brian = sim.managers.brian;
    place(sim, 'brian', 'promenade');
    const announced = {
      ...RivalAIController.planSingleRival(sim, brian),
      targetRoomId: 'lounge',
      actionKind: 'station' as const,
      reachableThisTurn: true,
    };
    expect(sim.useRoomStation('lounge').length).toBeGreaterThan(0); // player takes the AI Demo
    brian.mp = MP_PER_TURN;
    brian.ap = AP_PER_TURN;
    const res = RivalAIController.executeTurn(sim, 'brian', announced);
    expect(res.rerouted).toBe(true);
    expect(sim.stationClaims.lounge).toBe('justin');
  });

  it('awards crates to the first manager to walk in, and spawns them in the Cargo Hold every 2 rounds', () => {
    const sim = freshSim(92, 'justin');
    sim.rivalAutoplayEnabled = false;
    sim.endPlayerTurn(); // -> round 2
    expect(sim.round).toBe(2);
    expect(sim.getRoom('cargo')!.lootCrate).toBeTruthy();
    for (const r of sim.rooms) r.water = 0;
    place(sim, 'justin', 'bilge');
    sim.lockSprintUndoBaseline();
    sim.movePlayerToRoom('cargo');
    expect(sim.getRoom('cargo')!.lootCrate).toBeNull();
    expect(sim.player.heldLoot).not.toBeNull();
    expect(sim.canUndo).toBe(false); // the crate reveal commits the move
  });

  it('requires a staked seat to bid for the chopper', () => {
    const sim = freshSim(93, 'justin');
    sim.rivalAutoplayEnabled = false;
    sim.player.badges = { hype: true, impact: true, network: true };
    sim.player.badgeTiers = { hype: 1, impact: 1, network: 1 };
    sim.helicopter.phase = 'hovering';
    sim.helicopter.turnsLeft = 1;
    place(sim, 'justin', 'helipad');
    expect(sim.getLeadingHelipadBidder()).toBeNull();
    expect(sim.useRoomStation('helipad').length).toBeGreaterThan(0);
    expect(sim.player.seatStaked).toBe(true);
    expect(sim.getLeadingHelipadBidder()).toBe('justin');
    // Walking off the pad forfeits the stake.
    sim.movePlayerToRoom('bridge');
    expect(sim.player.seatStaked).toBe(false);
  });
});

describe('Push-your-luck layer: Hazard Pay, Sprint Goals and the Cross-Functional combo', () => {
  it('raises every payout as the ship floods', () => {
    const sim = freshSim(300, 'justin');
    expect(sim.floodStage).toBe(0);
    expect(sim.hazardPayMult).toBe(1);
    const before = sim.player.baseOfferK;
    expect(sim.addBaseOffer('justin', 200)).toBe(200);
    expect(sim.player.baseOfferK).toBe(before + 200);

    // 12 units of water aboard = flood stage 2 = +30%.
    sim.getRoom('infra')!.water = 4;
    sim.getRoom('bilge')!.water = 4;
    sim.getRoom('cargo')!.water = 4;
    expect(sim.floodStage).toBe(2);
    expect(sim.hazardPayMult).toBeCloseTo(1.3);
    expect(sim.addBaseOffer('justin', 200)).toBe(260);
    // Penalties and tiny amounts are not scaled.
    expect(sim.addBaseOffer('justin', -100)).toBe(-100);
  });

  it('pays the Sprint Goal once, to the first manager who completes it', () => {
    const sim = freshSim(301, 'justin');
    sim.rivalAutoplayEnabled = false;
    sim.roundBounty = { kind: 'station', roomId: 'promenade', title: 'test goal', rewardK: 180, claimedBy: null };
    place(sim, 'justin', 'promenade');
    const before = sim.player.baseOfferK;
    const events = sim.useRoomStation('promenade');
    expect(events.some((e) => e.type === 'action_fx' && e.popText.includes('SPRINT GOAL'))).toBe(true);
    expect(sim.roundBounty!.claimedBy).toBe('justin');
    expect(sim.player.baseOfferK).toBeGreaterThanOrEqual(before + 120 + 180);

    // A fresh goal is rolled every round.
    sim.endPlayerTurn();
    expect(sim.roundBounty === null || sim.roundBounty.claimedBy === null).toBe(true);

    // Fix goals are claimed by fixing that room (card or leak choice), not by other actions there.
    const sim2 = freshSim(302, 'justin');
    sim2.getRoom('server')!.water = 1;
    sim2.roundBounty = { kind: 'fix', roomId: 'server', title: 'test goal', rewardK: 200, claimedBy: null };
    place(sim2, 'justin', 'server');
    sim2.useRoomStation('server'); // Remote Hotfix is a station, not a fix of this room's leak
    expect(sim2.roundBounty!.claimedBy).toBeNull();
    expect(sim2.executeDirectPrincipledFix('server').length).toBeGreaterThan(0);
    expect(sim2.roundBounty!.claimedBy).toBe('justin');
  });

  it('rewards mixing action types in one turn, but not repeating one', () => {
    const sim = freshSim(303, 'justin');
    sim.roundBounty = null;
    place(sim, 'justin', 'promenade');
    sim.getRoom('promenade')!.water = 1;

    // Hype (Stage Demo) then Fix (leak choice) in the same turn = Cross-Functional.
    const first = sim.useRoomStation('promenade');
    expect(first.some((e) => e.type === 'action_fx' && e.popText.includes('CROSS-FUNCTIONAL'))).toBe(false);
    const second = sim.executeDirectPrincipledFix('promenade');
    expect(second.some((e) => e.type === 'action_fx' && e.popText.includes('CROSS-FUNCTIONAL +$75K'))).toBe(true);

    // Two fixes in a row: no combo.
    const sim2 = freshSim(304, 'justin');
    sim2.roundBounty = null;
    place(sim2, 'justin', 'server');
    sim2.getRoom('server')!.water = 2;
    sim2.getRoom('galley')!.water = 1;
    sim2.executeDirectPrincipledFix('server');
    const again = sim2.executeDirectPrincipledFix('galley');
    expect(again.length).toBeGreaterThan(0);
    expect(again.some((e) => e.type === 'action_fx' && e.popText.includes('CROSS-FUNCTIONAL'))).toBe(false);

    // The combo resets every turn.
    sim.rivalAutoplayEnabled = false;
    sim.endPlayerTurn();
    expect(sim.player.turnCategories).toEqual([]);
  });
});

describe('Card keywords, build perks and the Elite rival', () => {
  it('pays DRY RUN, VIRAL and LEVERAGE when their conditions are met', () => {
    const sim = freshSim(400, 'justin');
    sim.roundBounty = null;
    place(sim, 'justin', 'server');
    const server = sim.getRoom('server')!;

    // DRY RUN: a fix that takes a wet room to 0 water.
    server.water = 1;
    expect(sim.getCardSynergy('root_cause_patch', server, 1, 0)).toEqual({ bonusK: 50, label: 'DRY RUN' });
    expect(sim.getCardSynergy('root_cause_patch', server, 3, 2)).toBeNull();
    expect(sim.getCardRoomPreviews('root_cause_patch').server.rewardText).toContain('DRY RUN');
    sim.playerHand[0] = { uid: 'k1', cardId: 'root_cause_patch', played: false };
    const ev = sim.playHandCard('k1', 'server');
    expect(ev.some((e) => e.type === 'action_fx' && e.popText.includes('DRY RUN'))).toBe(true);

    // VIRAL: +$45K per rival in the room when you play a Hype card there.
    place(sim, 'brian', 'server');
    place(sim, 'michael', 'server');
    expect(sim.getCardSynergy('ship_ai_demo', server, 0, 0)).toEqual({ bonusK: 90, label: 'VIRAL' });
    place(sim, 'brian', 'bridge');
    place(sim, 'michael', 'bridge');
    expect(sim.getCardSynergy('ship_ai_demo', server, 0, 0)).toBeNull();

    // LEVERAGE: Network / Sabotage cards pay extra only while you trail the leader.
    sim.managers.brian.baseOfferK = 99999;
    expect(sim.getCardSynergy('code_audit', server, 0, 0)).toEqual({ bonusK: 60, label: 'LEVERAGE' });
    sim.player.baseOfferK = 999999;
    expect(sim.getCardSynergy('code_audit', server, 0, 0)).toBeNull();
    // Movement cards have no keyword.
    expect(sim.getCardSynergy('sprint_dash', server, 0, 0)).toBeNull();
  });

  it('lets perks reshape the run: doubled combos and early Hazard Pay', () => {
    const plain = new GameSimulation({ shipIndex: 0, playerId: 'justin', seed: 401 });
    const storm = new GameSimulation({ shipIndex: 0, playerId: 'justin', seed: 401, playerPerks: ['storm_chaser'] });
    for (const s of [plain, storm]) for (const r of s.rooms) r.water = 0;
    expect(plain.getHazardPayMultFor('justin')).toBe(1);
    expect(storm.getHazardPayMultFor('justin')).toBeCloseTo(1.15);
    expect(storm.getHazardPayMultFor('brian')).toBe(1); // rivals do not share your perk
    expect(storm.addBaseOffer('justin', 200)).toBe(230);

    const combo = new GameSimulation({ shipIndex: 0, playerId: 'justin', seed: 402, playerPerks: ['combo_architect'] });
    for (const r of combo.rooms) {
      r.water = 0;
      r.crisis = null;
    }
    combo.roundBounty = null;
    place(combo, 'justin', 'promenade');
    combo.getRoom('promenade')!.water = 1;
    combo.useRoomStation('promenade');
    const second = combo.executeDirectPrincipledFix('promenade');
    expect(second.some((e) => e.type === 'action_fx' && e.popText.includes('CROSS-FUNCTIONAL +$150K'))).toBe(true);
  });

  it('fields exactly one Elite rival (+1 MP) from the fourth ship on', () => {
    for (const shipIndex of [0, 1, 2]) {
      const sim = new GameSimulation({ shipIndex, playerId: 'justin', seed: 500 + shipIndex });
      expect(sim.activeManagerIds.filter((id) => sim.managers[id].elite).length).toBe(0);
    }
    for (const shipIndex of [3, 4]) {
      const sim = new GameSimulation({ shipIndex, playerId: 'justin', seed: 500 + shipIndex });
      const elites = sim.activeManagerIds.filter((id) => sim.managers[id].elite);
      expect(elites.length).toBe(1);
      expect(sim.managers[elites[0]].isPlayer).toBe(false);
      expect(sim.managers[elites[0]].maxMp).toBe(MP_PER_TURN + 1);
      sim.endPlayerTurn();
      expect(sim.managers[elites[0]].maxMp).toBe(MP_PER_TURN + 1);
    }
  });

  it('counts what the player used for local telemetry and explains a sinking', () => {
    const sim = freshSim(403, 'justin');
    place(sim, 'justin', 'promenade');
    sim.useRoomStation('promenade');
    expect(sim.usageStats['station:stage_demo']).toBe(1);

    // Flood the ship: the post-mortem log says how close the chopper was.
    sim.rivalAutoplayEnabled = false;
    for (const r of sim.getWorkingRooms()) r.water = 4;
    sim.endPlayerTurn();
    expect(sim.outcome).toBe('ship_sunk');
    expect(sim.postExitLog.join(' ')).toMatch(/unbanked/);
    expect(sim.postExitLog.join(' ')).toMatch(/Chopper #1/);
  });
});

describe('Rival AI stays inside its budget', () => {
  it('never spends more MP than it has, across many seeded rounds', () => {
    for (let seed = 1; seed <= 12; seed++) {
      const sim = new GameSimulation({ shipIndex: seed % 5, playerId: 'travis', seed: 9000 + seed * 17 });
      for (let round = 0; round < 10 && sim.outcome === 'ongoing'; round++) {
        const events: SimAnimEvent[] = sim.endPlayerTurn();
        let active: ManagerId | null = null;
        let spent = 0;
        let bonus = 0;
        let actions = 0;
        for (const e of events) {
          if (e.type === 'turn_start') {
            active = e.isPlayer ? null : e.managerId;
            spent = 0;
            bonus = 0;
            actions = 0;
          } else if (e.type === 'move_step' && e.actorId === active) {
            spent += e.mpCost;
            expect(e.mpLeft).toBeGreaterThanOrEqual(0);
          } else if (e.type === 'action_fx' && e.actorId === active) {
            if (e.popText.includes('HUSTLE')) {
              bonus += HUSTLE_MP;
              actions++;
            } else if (e.popText.includes('DOUBLE SHOT')) {
              bonus += DOUBLE_SHOT_MP;
              actions++;
            } else if (e.fxKind !== 'vest' && e.fxKind !== 'shutter') {
              actions++;
            }
          } else if (e.type === 'turn_end' && active) {
            // maxMp is 4, or 5 for the Elite rival on later ships.
            expect(spent).toBeLessThanOrEqual(sim.managers[active].maxMp + bonus);
            expect(sim.managers[active].maxMp).toBeLessThanOrEqual(MP_PER_TURN + 1);
            expect(actions).toBeLessThanOrEqual(AP_PER_TURN + 1); // +1: free gadget
            expect(sim.managers[active].mp).toBeGreaterThanOrEqual(0);
            expect(sim.managers[active].ap).toBeGreaterThanOrEqual(0);
            active = null;
          }
        }
      }
    }
  });
});
