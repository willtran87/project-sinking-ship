import type { GameSimulation } from './GameSimulation';
import { AP_PER_TURN, HUSTLE_MP, MP_PER_TURN } from './ShipLayout';
import {
  ManagerId,
  ManagerState,
  RivalPlannedActionKind,
  RivalTelegraph,
  SimAnimEvent,
} from './types';

type RoomActionKind =
  | 'fix_room'
  | 'ai_shortcut_room'
  | 'audit_demo'
  | 'flush_grate'
  | 'reorg_crisis';

/** One thing a rival could go and do: a place, an action there, and how much they want it. */
export interface RivalObjective {
  key: string;
  roomId: string;
  kind: RivalPlannedActionKind;
  /** Raw desirability before distance and contest discounts. */
  value: number;
  /** AP the action itself needs once on site (0 = just being there is the point). */
  needsAp: number;
  label: string;
  icon: string;
  /** Someone acting before this rival is closer, so it may be gone by their turn. */
  contested: boolean;
  /** MP from where the rival stands. */
  mpCost: number;
  /** Turns until the rival can be on site with the AP to act (1 = this turn). */
  rounds: number;
  /** value / rounds, with the contest discount applied. Highest wins. */
  score: number;
}

interface Budget {
  mp: number;
  ap: number;
}

export interface RivalTurnResult {
  events: SimAnimEvent[];
  intentLabel: string;
  rerouted: boolean;
  logText: string;
}

const FULL_BUDGET: Budget = { mp: MP_PER_TURN, ap: AP_PER_TURN };
const CONTEST_DISCOUNT = 0.7;

export class RivalAIController {
  // ==================== TELEGRAPHS (a promise about the rival's NEXT turn) ====================

  public static computeTelegraphs(sim: GameSimulation): Record<string, RivalTelegraph> {
    const out: Record<string, RivalTelegraph> = {};
    for (const id of sim.activeManagerIds) {
      if (id === sim.playerId) continue;
      const m = sim.managers[id];
      if (!m || m.status !== 'active') continue;
      out[id] = this.planSingleRival(sim, m);
    }
    return out;
  }

  /** The rival's announced intent, planned with a fresh turn's MP/AP from where they stand now. */
  public static planSingleRival(sim: GameSimulation, m: ManagerState): RivalTelegraph {
    const best = this.planTurn(sim, m, FULL_BUDGET)[0];
    return this.toTelegraph(sim, m, best);
  }

  private static toTelegraph(sim: GameSimulation, m: ManagerState, obj: RivalObjective): RivalTelegraph {
    const room = sim.getRoom(obj.roomId)!;
    const path = sim.findShortestPath(m.id, obj.roomId);
    return {
      managerId: m.id,
      targetRoomId: obj.roomId,
      targetDeck: room.deck,
      targetX: sim.getManagerSlotX(m.id, room),
      waypoints: path.waypoints,
      actionKind: obj.kind,
      shortLabel: obj.label,
      icon: obj.icon,
      mpCost: obj.mpCost,
      reachableThisTurn: obj.rounds <= 1,
    };
  }

  // ==================== PLANNING: utility over reachable objectives ====================

  /**
   * Score every objective the rival could pursue: persona-weighted value, divided by
   * the number of turns needed to get there with the given MP/AP, and discounted when
   * a manager who acts earlier this round is closer. Sorted best first; never empty.
   */
  public static planTurn(
    sim: GameSimulation,
    m: ManagerState,
    budget: Budget = { mp: m.mp, ap: m.ap },
    skipKeys?: Set<string>,
  ): RivalObjective[] {
    const raw = this.collectObjectives(sim, m);
    const dist = sim.getMoveCostMap(m.id);
    const aheadOfMe = this.getManagersActingBefore(sim, m.id);
    const aheadDist = aheadOfMe.map((id) => sim.getMoveCostMap(id));

    const out: RivalObjective[] = [];
    for (const o of raw) {
      if (skipKeys?.has(o.key)) continue;
      const mpCost = o.roomId === m.roomId ? 0 : dist[o.roomId];
      if (mpCost === undefined || !Number.isFinite(mpCost)) continue;
      if (o.needsAp > budget.ap && mpCost === 0) continue;

      const rounds = this.roundsToReach(mpCost, o.needsAp, budget);
      const contested =
        o.contestable &&
        aheadDist.some((d) => {
          const c = d[o.roomId];
          return Number.isFinite(c) && c <= MP_PER_TURN && c < mpCost;
        });
      // Burning AP on Hustle to make it this turn is worth a little less than walking in.
      const hustleTax = rounds === 1 && mpCost > budget.mp ? 0.9 : 1;
      // Deadline objectives (the chopper run) are only offered when it is time to go,
      // so being far away must not talk the rival out of leaving.
      const score = o.deadline
        ? o.value
        : (o.value / rounds) * (contested ? CONTEST_DISCOUNT : 1) * hustleTax;
      out.push({
        key: o.key,
        roomId: o.roomId,
        kind: o.kind,
        value: o.value,
        needsAp: o.needsAp,
        label: o.label,
        icon: o.icon,
        contested,
        mpCost,
        rounds,
        score,
      });
    }

    if (out.length === 0) {
      const home = sim.getManagerOwnedRooms(m.id)[0] ?? sim.getRoom(m.roomId) ?? sim.getWorkingRooms()[0];
      out.push({
        key: `reposition:${home.id}`,
        roomId: home.id,
        kind: 'reposition',
        value: 10,
        needsAp: 0,
        label: 'Hold Room',
        icon: '📍',
        contested: false,
        mpCost: home.id === m.roomId ? 0 : dist[home.id] ?? 99,
        rounds: 1,
        score: 10,
      });
    }

    out.sort((a, b) => b.score - a.score || a.mpCost - b.mpCost);
    return out;
  }

  /** Turns until the rival is on site with `needsAp` AP in hand (Hustle converts spare AP to MP). */
  private static roundsToReach(mpCost: number, needsAp: number, budget: Budget): number {
    const spareAp = Math.max(0, budget.ap - needsAp);
    if (budget.ap >= needsAp && mpCost <= budget.mp + spareAp * HUSTLE_MP) return 1;
    // This turn: go flat out. Later turns: full MP plus whatever AP the action leaves over.
    const afterThisTurn = mpCost - (budget.mp + budget.ap * HUSTLE_MP);
    const perLaterTurn = MP_PER_TURN + Math.max(0, AP_PER_TURN - needsAp) * HUSTLE_MP;
    return 1 + Math.max(1, Math.ceil(afterThisTurn / perLaterTurn));
  }

  /** Managers who still get a turn this round before `id` does. */
  private static getManagersActingBefore(sim: GameSimulation, id: ManagerId): ManagerId[] {
    const myIdx = sim.turnOrder.indexOf(id);
    if (myIdx < 0) return [];
    const out: ManagerId[] = [];
    for (let i = Math.max(0, sim.activeTurnIdx); i < myIdx; i++) {
      const other = sim.turnOrder[i];
      if (other !== id && sim.managers[other]?.status === 'active') out.push(other);
    }
    return out;
  }

  private static collectObjectives(
    sim: GameSimulation,
    m: ManagerState,
  ): Array<{
    key: string;
    roomId: string;
    kind: RivalPlannedActionKind;
    value: number;
    needsAp: number;
    label: string;
    icon: string;
    contestable: boolean;
    deadline?: boolean;
  }> {
    const out: ReturnType<typeof RivalAIController.collectObjectives> = [];
    const h = sim.helicopter;
    const maxWater = sim.getManagerMaxWater(m.id);
    const emergency = sim.isManagerSubmergedLocked(m.id) || maxWater >= 3;
    const persona = m.personaId ?? 'sprinter';
    const leaderId = sim.getTopLeaderId();
    const padLeaderId = sim.getLeadingHelipadBidder();
    const vetBoost = sim.difficulty !== 'standard' ? 24 : 0;

    // Mid-match Savior Pivot: trailing badly late with a half-reinforced hull -> become a Loyalist.
    const myLiveComp = sim.calculateLiveCompBreakdown(m.id).totalCompK;
    const leaderLiveComp = sim.calculateLiveCompBreakdown(leaderId).totalCompK;
    if (
      sim.sprint >= 6 &&
      leaderLiveComp - myLiveComp >= 550 &&
      sim.reinforcedRoomCount >= Math.ceil(sim.saveShipReinforcedTarget / 2) &&
      persona !== 'bomber'
    ) {
      m.agenda = 'turnaround_loyalist';
    }
    const agenda = m.agenda ?? 'vibe_sprinter';
    const loyalist = agenda === 'turnaround_loyalist';
    const needGoldSeals = h.chopperNumber >= 2 && sim.getGoldBadgeCount(m.id) < 2;

    const add = (
      kind: RivalPlannedActionKind,
      roomId: string,
      value: number,
      label: string,
      icon: string,
      needsAp = 1,
      contestable = false,
      deadline = false,
    ) => {
      if (value <= 0) return;
      // The round's Sprint Goal is extra money on the table for whoever gets there first.
      const b = sim.roundBounty;
      const hitsGoal =
        b &&
        !b.claimedBy &&
        b.roomId === roomId &&
        ((b.kind === 'station' && kind === 'station') || (b.kind === 'fix' && kind === 'fix_room'));
      out.push({
        key: `${kind}:${roomId}`,
        roomId,
        kind,
        value: value + (hitsGoal ? 85 : 0),
        needsAp,
        label,
        icon,
        contestable: contestable || Boolean(hitsGoal),
        deadline,
      });
    };

    // ---- 1. Chopper timing: head for the Helipad based on MP distance vs the countdown ----
    const skippingEarlyChopper =
      (loyalist || persona === 'whale') && h.chopperNumber === 1 && h.totalChoppers > 1 && !emergency;
    const tryingToSaveShipNow =
      loyalist && sim.reinforcedRoomCount >= sim.saveShipReinforcedTarget - 2 && !emergency;

    if (
      h.phase !== 'exhausted' &&
      sim.canManagerBoardChopper(m) &&
      !skippingEarlyChopper &&
      !tryingToSaveShipNow
    ) {
      const myComp = sim.calculateLiveCompBreakdown(m.id, h.chopperNumber).totalCompK;
      const padComp = padLeaderId ? sim.calculateLiveCompBreakdown(padLeaderId, h.chopperNumber).totalCompK : 0;
      const canBeatPad = !padLeaderId || padLeaderId === m.id || myComp >= padComp;
      const hoverLen = sim.mutator.id === 'zirp_hangover' ? 1 : 2;
      const liftoffRound = h.phase === 'hovering' ? sim.sprint + h.turnsLeft - 1 : h.arrivalSprint + hoverLen - 1;
      const roundsAvail = liftoffRound - sim.sprint + 1;

      if (m.roomId === 'helipad' && m.seatStaked) {
        if (canBeatPad && roundsAvail <= 2) add('reposition', 'helipad', 400, 'Hold Helipad', '👑', 0, false, true);
      } else if (canBeatPad) {
        const padMp = m.roomId === 'helipad' ? 0 : sim.findShortestPath(m.id, 'helipad').mpCost;
        const eta = this.roundsToReach(padMp, 1, { mp: m.mp > 0 ? m.mp : MP_PER_TURN, ap: m.ap > 0 ? m.ap : AP_PER_TURN });
        // Keep earning until the last turn that still makes liftoff, then break for the pad.
        // (Cautious personas leave a round of slack.)
        const slack = persona === 'whale' || persona === 'auditor' ? 1 : 0;
        if (padMp < 99 && eta <= roundsAvail && eta >= roundsAvail - slack) {
          add('helipad', 'helipad', (persona === 'sprinter' ? 390 : 360) + vetBoost, 'Stake Helipad Seat', '🚁', 1, false, true);
        }
      }
    }

    // ---- 2. Station Actions (once per round: first manager there claims it) ----
    const station = (roomId: string) => sim.getStationInfo(roomId, m.id);
    const stationOpen = (roomId: string) => Boolean(station(roomId)?.legal);

    const wantsNetwork = !m.badges.network || (needGoldSeals && m.badgeTiers.network === 1);
    if (wantsNetwork && !emergency && stationOpen('recruiter_lounge')) {
      add('station', 'recruiter_lounge', persona === 'sprinter' ? 215 : 182, 'Recruiter Call', '☕', 1, true);
    }

    const needHype = !m.badges.hype ? (persona === 'sprinter' ? 92 : 72) : needGoldSeals && m.badgeTiers.hype === 1 ? 55 : 0;
    if (!emergency && stationOpen('promenade')) {
      add('station', 'promenade', 70 + needHype + (loyalist ? 25 : 0), 'Stage Demo', '🎤', 1, true);
    }
    if (!emergency && (!loyalist || !m.badges.hype) && stationOpen('lounge')) {
      const grifterBias = agenda === 'vibe_sprinter' || persona === 'bomber' || m.id === 'brian' ? 44 : 12;
      add('station', 'lounge', 132 + needHype + grifterBias, 'AI Demo', '🤖', 1, true);
    }

    const needImpact = !m.badges.impact ? (persona === 'sprinter' ? 90 : 65) : needGoldSeals && m.badgeTiers.impact < 2 ? 70 : 0;
    if (stationOpen('infra')) {
      add('station', 'infra', 125 + needImpact + (loyalist ? 40 : 0) + (m.id === 'travis' ? 24 : 0), 'Deep Fix', '🛠', 1, true);
    }

    if (stationOpen('bridge') && !emergency) {
      add('station', 'bridge', (leaderId === m.id ? 78 : 34) + (persona === 'whale' ? 26 : 0), "Captain's Log", '🧭', 1, true);
    }

    const hotfix = station('server');
    if (hotfix?.legal && hotfix.targetRoomId) {
      const tgt = sim.getRoom(hotfix.targetRoomId)!;
      add('station', 'server', 62 + (tgt.ownerId === m.id ? 70 : 0) + (loyalist ? 48 : 0) + tgt.water * 10, 'Remote Hotfix', '🖥️', 1, true);
    }

    const harden = station('platform');
    if (harden?.legal && harden.targetRoomId) {
      const tgt = sim.getRoom(harden.targetRoomId)!;
      const ownFuse = tgt.latentDefect?.authorId === m.id && tgt.latentDefect.turnsLeft <= 1 ? 120 : 0;
      add('station', 'platform', 55 + (loyalist ? 100 : 0) + ownFuse, 'Harden', '🛡️', 1, true);
    }

    if (stationOpen('bilge')) {
      const deck1 = sim.getWorkingRooms().filter((r) => r.deck === 1);
      const deck1Water = deck1.reduce((s, r) => s + r.water, 0);
      const mineWet = deck1.some((r) => r.ownerId === m.id && r.water >= 2) ? 80 : 0;
      add('station', 'bilge', 30 + deck1Water * 9 + mineWet + (loyalist ? 55 : 0), 'Run Pump', '💧', 1, true);
    }

    const reassign = station('comms');
    const myHome = sim.getManagerOwnedRooms(m.id)[0];
    if (reassign?.legal && !loyalist && myHome?.crisis) {
      const padUrgency = padLeaderId && padLeaderId !== m.id ? 45 + vetBoost : 0;
      const spite = persona === 'hunter' || m.id === 'michael' || m.grudge || padUrgency > 0;
      add('station', 'comms', (spite ? 142 : 84) + (m.grudge ? 24 : 0) + (persona === 'hunter' ? 28 : 0) + padUrgency, 'Reassign Leak', '🔀', 1, true);
    }

    // ---- 3. Working rooms: leaks, patches, audits and crates (all ON-SITE) ----
    for (const room of sim.getWorkingRooms()) {
      const isMine = room.ownerId === m.id;
      const isLeaderRoom =
        Boolean(room.ownerId) && (room.ownerId === leaderId || room.ownerId === padLeaderId) && !isMine;
      const padSabotageUrgency =
        padLeaderId && padLeaderId !== m.id && room.ownerId === padLeaderId ? 45 + vetBoost : 0;
      const crateBonus = room.lootCrate ? 52 : 0;
      const submerged = room.water >= 4;

      if (room.lootCrate && room.id !== m.roomId) {
        add('grab_crate', room.id, 96 + (persona === 'whale' ? 20 : 0), 'Grab Crate', '🎁', 0, true);
      }

      // A. Git Blame a suspect patch made by someone else.
      if (room.patchState === 'patched' && room.patchedBy && room.patchedBy !== m.id) {
        const glitchingNow = room.latentDefect && room.latentDefect.turnsLeft <= 1 ? 55 : 0;
        const auditorBias = persona === 'auditor' || loyalist ? 52 : room.patchedBy === leaderId ? 28 : 0;
        const goldNet = needGoldSeals && m.badgeTiers.network === 1 ? 50 : 0;
        add(
          'audit_demo',
          room.id,
          (!m.badges.network ? 195 : 138) + goldNet + auditorBias + glitchingNow + crateBonus,
          'Git Blame',
          '🔍',
          1,
          true,
        );
      }

      // B. Principled fix. (Both this and the AI shortcut telegraph as "Patch Room": players must deduce.)
      // Only where there is real work: a leak, a forecast, standing water, or (for loyalists)
      // a suspect patch to make good. No farming payouts off dry, healthy rooms.
      if (
        room.crisis ||
        room.forecastCrisis ||
        room.water >= 2 ||
        (loyalist && room.patchState === 'patched')
      ) {
        const fixNeedImpact = !m.badges.impact
          ? persona === 'sprinter'
            ? 90
            : 65
          : needGoldSeals && m.badgeTiers.impact === 1
            ? 55
            : 0;
        const loyalistBias = loyalist
          ? 55 + (room.patchState === 'patched' ? 25 : 0)
          : m.id === 'justin' || m.id === 'travis'
            ? 24
            : 0;
        const commonsUrgency = !room.ownerId ? room.water * 14 + (room.crisis ? 12 : 0) : 0;
        add(
          'fix_room',
          room.id,
          (isMine ? 136 : 96) +
            fixNeedImpact +
            loyalistBias +
            commonsUrgency +
            (emergency && isMine ? 110 : 0) +
            (submerged ? 30 : 0) +
            crateBonus,
          isMine ? 'Patch Own Room' : 'Patch Room',
          '🔧',
          1,
          Boolean(room.crisis),
        );
      }

      // C. Disguised AI shortcut: big $TC, hidden 2-round defect.
      if (!emergency && (!loyalist || !m.badges.hype) && !room.latentDefect && !submerged) {
        const grifterBias = agenda === 'vibe_sprinter' || persona === 'bomber' || m.id === 'brian' ? 44 : 12;
        const antiSavior =
          !loyalist && sim.reinforcedRoomCount >= 3 && room.patchState === 'reinforced' ? 38 : 0;
        const huntLeader = (persona === 'hunter' || m.grudge) && isLeaderRoom ? 34 : 0;
        add(
          'ai_shortcut_room',
          room.id,
          (isMine ? 104 : 132) + needHype + grifterBias + antiSavior + huntLeader + padSabotageUrgency + crateBonus,
          isMine ? 'Patch Own Room' : 'Patch Room',
          '🔧',
          1,
          Boolean(room.crisis),
        );
      }

      // D. Flush own flooded upper room down the grate.
      if (room.water >= 2 && room.deck > 1 && isMine && !loyalist) {
        add(
          'flush_grate',
          room.id,
          (emergency ? 235 : 138) + (m.id === 'michael' ? 25 : 0) + (persona === 'hunter' ? 32 : 0) + crateBonus,
          'Flush Grate',
          '▼',
        );
      }

      // E. Dump own leak on a rival from where it stands.
      if (
        isMine &&
        room.crisis &&
        !loyalist &&
        (persona === 'hunter' || m.id === 'michael' || m.grudge || padSabotageUrgency > 0)
      ) {
        add(
          'reorg_crisis',
          room.id,
          136 + (m.grudge ? 24 : 0) + (persona === 'hunter' ? 28 : 0) + padSabotageUrgency + crateBonus,
          'Dump Leak',
          '🔀',
        );
      }
    }

    return out;
  }

  // ==================== EXECUTION: one visible step at a time ====================

  /**
   * Play out a rival's whole turn. Intent is recomputed from the current state first
   * (if the announced target was taken they re-route with a bark). Every move leg,
   * Hustle and action is its own animation event, so the player can watch the route.
   */
  public static executeTurn(sim: GameSimulation, id: ManagerId, announced?: RivalTelegraph): RivalTurnResult {
    const m = sim.managers[id];
    const events: SimAnimEvent[] = [];
    const result: RivalTurnResult = { events, intentLabel: '', rerouted: false, logText: '' };
    if (!m || m.status !== 'active') return result;

    const startRoomId = m.roomId;
    const startMp = m.mp;
    let hustles = 0;
    const actionBits: string[] = [];
    const noteAction = (evts: SimAnimEvent[]) => {
      for (const ev of evts) {
        if (ev.type === 'action_fx' && ev.actorId === id) {
          actionBits.push(ev.popText.replace(`${m.name}: `, '').replace(/!+$/, ''));
        }
      }
    };

    // Free gadget + grudge shutter before anything else.
    const gadgetEvents = sim.executeCpuGadgetIfReady(id);
    events.push(...gadgetEvents);
    noteAction(gadgetEvents);

    if (m.allHandsCharges > 0 && sim.helicopter.phase === 'hovering') {
      const player = sim.player;
      if (
        (m.grudge || m.personaId === 'hunter' || sim.difficulty !== 'standard') &&
        player?.status === 'active' &&
        player.deck < sim.maxDeck &&
        sim.canManagerBoardChopper(player)
      ) {
        // Lock the top of the east ladder: the short road to the chopper.
        events.push(...sim.triggerAllHandsShutter(id, 2, sim.maxDeck - 1));
      }
    }

    const failed = new Set<string>();
    let first = true;

    for (let guard = 0; guard < 6 && m.status === 'active' && (m.ap > 0 || m.mp > 0); guard++) {
      // With no AP left, plan as if next turn's AP were in hand: this is pre-positioning.
      const prePositioning = m.ap <= 0;
      const plan = this.planTurn(sim, m, { mp: m.mp, ap: prePositioning ? AP_PER_TURN : m.ap }, failed);
      const obj = plan[0];
      if (!obj) break;

      if (first) {
        first = false;
        result.intentLabel = obj.label;
        m.intentLabel = obj.label;
        if (
          announced &&
          announced.reachableThisTurn &&
          (announced.targetRoomId !== obj.roomId || announced.actionKind !== obj.kind)
        ) {
          result.rerouted = true;
          sim.setBark(id, 'RE-ROUTING…', 1);
        }
      }

      // Already where they want to be with nothing to do there: hold.
      if (obj.needsAp === 0 && obj.roomId === m.roomId) break;

      // Convert AP to MP if that gets them on site this turn with the AP to act.
      // The Helipad run is the exception: when the clock is tight they Hustle flat out.
      if (!prePositioning && obj.mpCost > m.mp) {
        const shortBy = obj.mpCost - m.mp;
        const need = Math.ceil(shortBy / HUSTLE_MP);
        const canFinish = need + obj.needsAp <= m.ap;
        const burn = canFinish ? need : obj.kind === 'helipad' ? m.ap : 0;
        for (let i = 0; i < burn; i++) {
          const hv = sim.hustle(id);
          if (hv.length === 0) break;
          events.push(...hv);
          hustles++;
        }
      }

      if (obj.roomId !== m.roomId) {
        const before = m.roomId;
        events.push(...sim.walkManagerTo(id, obj.roomId, undefined, { allowPartial: true }));
        if (m.roomId !== obj.roomId) {
          // Out of boots (or cut off). If they did not move at all, stop trying this one.
          if (m.roomId === before) failed.add(obj.key);
          if (m.mp <= 0 || m.roomId !== before) break;
          continue;
        }
      }

      if (prePositioning || obj.needsAp === 0) {
        if (obj.kind === 'grab_crate') failed.add(obj.key);
        if (prePositioning) break;
        continue;
      }

      const apBefore = m.ap;
      let acted: SimAnimEvent[] = [];
      if (obj.kind === 'helipad') acted = sim.executeStation(id, 'helipad');
      else if (obj.kind === 'station') acted = sim.executeStation(id, obj.roomId);
      else if (obj.kind !== 'reposition' && obj.kind !== 'grab_crate' && obj.kind !== 'demo_room' && obj.kind !== 'lounge_call') {
        acted = sim.executeRivalRoomAction(id, obj.roomId, obj.kind as RoomActionKind);
      }
      events.push(...acted);
      noteAction(acted);
      if (m.ap === apBefore) failed.add(obj.key);

      // Staked and leading on the pad: nothing left worth leaving for.
      if (m.roomId === 'helipad' && m.seatStaked && sim.getLeadingHelipadBidder() === id) break;
    }

    // ---- One-line ticker entry: "Brian · 3 MP → AI Lounge · AI Demo +$180K" ----
    const mpSpent = Math.max(0, startMp + hustles * HUSTLE_MP - m.mp);
    const here = sim.getRoom(m.roomId);
    const parts = [m.name];
    if (m.roomId !== startRoomId && here) parts.push(`${mpSpent} MP → ${here.shortName}`);
    if (actionBits.length > 0) parts.push(actionBits.join(' + '));
    if (parts.length === 1) parts.push(result.rerouted ? 'Re-routing' : 'Holds position');
    result.logText = parts.join(' · ');
    if (!result.intentLabel) result.intentLabel = 'Holds position';
    return result;
  }
}
