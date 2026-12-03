import { DECK_CARD_CATALOG } from '../../src/content/satire';
import { GameSimulation } from '../../src/core/GameSimulation';
import { AP_PER_TURN, HUSTLE_MP, MP_PER_TURN } from '../../src/core/ShipLayout';
import { ManagerId, MatchOutcome } from '../../src/core/types';

/**
 * Scripted "player" bots for the round-based Monte Carlo. They only use the public
 * player API (move, Hustle, stations, cards, leak choices), so they obey MP/AP too.
 */
export type BotStyle =
  | 'one_button_spammer'
  | 'early_chopper_taker'
  | 'bidding_combo_master'
  | 'turnaround_savior';

/** Rounds (including this one) in which the player can still stake before the current chopper lifts off. */
function roundsUntilLiftoff(sim: GameSimulation): number {
  const h = sim.helicopter;
  const hoverLen = sim.mutator.id === 'zirp_hangover' ? 1 : 2;
  const liftoffRound = h.phase === 'hovering' ? sim.round + h.turnsLeft - 1 : h.arrivalSprint + hoverLen - 1;
  return liftoffRound - sim.round + 1;
}

/** Turns the player needs to be standing on the Helipad with a staked seat (1 = this turn). */
function turnsToStakeSeat(sim: GameSimulation): number {
  const p = sim.player;
  if (p.roomId === 'helipad') return p.seatStaked ? 0 : p.ap >= 1 ? 1 : 2;
  const c = sim.findShortestPath(sim.playerId, 'helipad').mpCost;
  if (c >= 99) return 99;
  if (p.ap >= 1 && c <= p.mp + (p.ap - 1) * HUSTLE_MP) return 1;
  const after = c - (p.mp + p.ap * HUSTLE_MP);
  return 1 + Math.max(1, Math.ceil(after / (MP_PER_TURN + (AP_PER_TURN - 1) * HUSTLE_MP)));
}

/** Walk (Hustling if needed) to the Helipad and stake a seat. Returns true once the bot is done for the turn. */
function runForChopper(sim: GameSimulation): boolean {
  const p = sim.player;
  if (p.roomId !== 'helipad') {
    const c = sim.findShortestPath(sim.playerId, 'helipad').mpCost;
    const canFinishNow = p.ap >= 1 && c <= p.mp + (p.ap - 1) * HUSTLE_MP;
    while (c > sim.player.mp && sim.player.ap > (canFinishNow ? 1 : 0)) {
      if (sim.hustle().length === 0) break;
    }
    sim.movePlayerToRoom('helipad');
  }
  if (sim.player.roomId === 'helipad' && !sim.player.seatStaked) {
    sim.useRoomStation('helipad');
  }
  return true;
}

export function playBotTurn(sim: GameSimulation, style: BotStyle): void {
  const pid = sim.playerId;
  if (!sim.isPlayerTurn || sim.player.status !== 'active') return;

  if (style !== 'one_button_spammer') {
    if (sim.canUsePlayerLoot()) sim.usePlayerLoot();
    if (sim.canUsePlayerGadget()) sim.usePlayerGadget();
  }

  const failed = new Set<string>();

  for (let step = 0; step < 10; step++) {
    const p = sim.player;
    if (p.status !== 'active') break;
    const h = sim.helicopter;
    const maxWater = sim.getManagerMaxWater(pid);
    const savior = style === 'turnaround_savior';

    if (style === 'one_button_spammer') {
      // Only plays Hype cards: never earns Impact or Network badges!
      const hypeSlot = sim.playerHand.find(
        (s) => !s.played && DECK_CARD_CATALOG[s.cardId].category === 'hype' && !failed.has(s.uid),
      );
      if (!hypeSlot) break;
      const tgt = sim.getBestTargetForCard(hypeSlot.cardId);
      if (!tgt || sim.playHandCard(hypeSlot.uid, tgt).length === 0) failed.add(hypeSlot.uid);
      continue;
    }

    if (savior && h.chopperNumber === 3 && h.phase === 'hovering' && sim.finalStandTurnsLeft === 0) {
      sim.pledgeStayAndSaveShip();
    }

    // ---- Chopper timing: leave when waiting one more round would risk missing liftoff ----
    const holdForLaterChopper =
      style === 'bidding_combo_master' &&
      h.chopperNumber === 1 &&
      h.totalChoppers >= 3 &&
      maxWater <= 2 &&
      sim.submergedRoomCount <= 2;
    if (!savior && !holdForLaterChopper && h.phase !== 'exhausted' && sim.canManagerBoardChopper(p)) {
      if (p.roomId === 'helipad' && p.seatStaked) {
        // Hold the pad; spend spare AP on anything playable from here.
      } else {
        const eta = turnsToStakeSeat(sim);
        const avail = roundsUntilLiftoff(sim);
        // Keep earning until the last turn that still makes liftoff.
        if (eta === avail) {
          runForChopper(sim);
          if (sim.player.roomId === 'helipad' || sim.player.mp <= 0) {
            if (sim.player.ap <= 0 || sim.player.roomId !== 'helipad') break;
          }
        }
      }
    }

    if (sim.player.ap <= 0) break;
    const onPadStaked = sim.player.roomId === 'helipad' && sim.player.seatStaked;

    type Option = { key: string; score: number; run: () => boolean };
    const options: Option[] = [];
    const needGold = (style === 'bidding_combo_master' || h.chopperNumber >= 2) && sim.getGoldBadgeCount(pid) < 2;

    // ---- Cards ----
    for (const slot of sim.playerHand) {
      if (slot.played || failed.has(slot.uid)) continue;
      const def = DECK_CARD_CATALOG[slot.cardId];
      if (def.selfTarget && slot.cardId !== 'calendar_hijack') continue;
      const tgt = sim.getBestTargetForCard(slot.cardId);
      if (!tgt) continue;
      const pv = sim.getCardRoomPreviews(slot.cardId)[tgt];
      if (!pv || !(pv.valid || pv.validAfterMove)) continue;
      if (onPadStaked && pv.mpCost > 0) continue; // never walk off a staked seat
      if (savior && def.category === 'hype') continue;

      let score = 50 - pv.mpCost * 8;
      if (def.apCost >= 2) score += 65;
      if (maxWater >= 3 && (def.category === 'fix' || slot.cardId === 'flush_grate')) score += 195;
      if (def.badgeGranted && !p.badges[def.badgeGranted]) score += 155;
      if (def.badgeGranted && p.badgeTiers[def.badgeGranted] === 1 && needGold) score += 125;
      if (def.category === 'fix') score += savior ? 150 : 55;
      if (def.category === 'hype' && maxWater <= 1) score += 60;
      if (def.category === 'network') score += 55;
      if (def.category === 'sabotage') score += 50;
      if (slot.cardId === 'calendar_hijack') score = 40;
      options.push({ key: slot.uid, score, run: () => sim.playHandCard(slot.uid, tgt).length > 0 });
    }

    // ---- Station Actions ----
    for (const room of sim.rooms) {
      const info = sim.getStationInfo(room.id);
      if (!info || !info.available || failed.has(`st:${room.id}`)) continue;
      if (onPadStaked && !info.onSite) continue;
      let score = 0;
      switch (info.kind) {
        case 'recruiter_call':
          score = !p.badges.network ? 230 : needGold && p.badgeTiers.network === 1 ? 190 : 95;
          break;
        case 'stage_demo':
          score = savior ? (!p.badges.hype ? 120 : 30) : !p.badges.hype ? 200 : needGold && p.badgeTiers.hype === 1 ? 170 : 85;
          break;
        case 'ai_demo':
          score = savior ? 0 : !p.badges.hype ? 215 : needGold && p.badgeTiers.hype === 1 ? 190 : 125;
          break;
        case 'deep_fix':
          score = p.badgeTiers.impact < 2 ? 225 : savior ? 170 : 115;
          break;
        case 'harden':
          score = savior ? 215 : 75;
          break;
        case 'run_pump':
          score = savior ? 125 : 45;
          break;
        case 'remote_hotfix':
          score = savior ? 105 : 50;
          break;
        case 'reassign':
          score = savior ? 0 : maxWater >= 2 ? 110 : 60;
          break;
        case 'captains_log':
          score = 18;
          break;
        default:
          score = 0;
      }
      if (score <= 0) continue;
      options.push({
        key: `st:${room.id}`,
        score: score - info.mpCost * 8,
        run: () => sim.useRoomStation(room.id).length > 0,
      });
    }

    // ---- Leak choices (Fix it Right / AI Patch / Git Blame), all on-site ----
    for (const room of sim.getWorkingRooms()) {
      if (failed.has(`dl:${room.id}`)) continue;
      const d = sim.getDirectRoomDilemmaOptions(room.id);
      if (onPadStaked) continue;
      const mine = room.ownerId === pid;
      const walk = d.mpCost * 8;
      if (d.canGitBlame) {
        const caught = room.latentDefect && room.latentDefect.authorId !== pid;
        options.push({
          key: `dl:${room.id}`,
          score: (caught ? 265 : savior ? 200 : 125) - walk,
          run: () => sim.executeDirectGitBlame(room.id).length > 0,
        });
      } else if (d.canPrincipledFix && (savior || room.water >= 2 || room.crisis || (mine && room.water >= 1))) {
        const urgent = mine && room.water >= 3 ? 240 : 0;
        const base = savior
          ? 175 + room.water * 20 + (room.patchState !== 'reinforced' ? 40 : 0)
          : 62 + room.water * 16 + (room.crisis ? 14 : 0) + (!p.badges.impact ? 150 : 0);
        options.push({
          key: `dl:${room.id}`,
          score: Math.max(urgent, base) - walk,
          run: () => sim.executeDirectPrincipledFix(room.id).length > 0,
        });
      } else if (!savior && d.canAiShortcut && maxWater <= 2) {
        options.push({
          key: `dl:${room.id}`,
          score: 108 + (!mine ? 12 : 0) + (!p.badges.hype ? 150 : 0) - walk,
          run: () => sim.executeDirectAiShortcut(room.id).length > 0,
        });
      }
    }

    options.sort((a, b) => b.score - a.score);
    const pick = options[0];
    if (!pick) break;
    if (!pick.run()) failed.add(pick.key);
  }

  // ---- Leftover boots: pre-position for next turn ----
  const p = sim.player;
  if (sim.isPlayerTurn && p.status === 'active' && p.mp > 0 && style !== 'one_button_spammer') {
    const onPadStaked = p.roomId === 'helipad' && p.seatStaked;
    const h = sim.helicopter;
    if (!onPadStaked) {
      let dest: string | null = null;
      if (style === 'turnaround_savior') {
        dest =
          sim
            .getWorkingRooms()
            .filter((r) => r.patchState !== 'reinforced' && r.id !== p.roomId)
            .sort(
              (a, b) =>
                sim.findShortestPath(sim.playerId, a.id).mpCost - sim.findShortestPath(sim.playerId, b.id).mpCost,
            )[0]?.id ?? null;
      } else if (!p.badges.network) dest = 'recruiter_lounge';
      else if (sim.canManagerBoardChopper(p) && h.phase !== 'exhausted' && roundsUntilLiftoff(sim) <= 3) dest = 'comms';
      else if (p.badgeTiers.impact < 2) dest = 'infra';
      if (dest && dest !== p.roomId) sim.movePlayerToRoom(dest);
    }
    const unplayed = sim.playerHand.find((s) => !s.played);
    if (unplayed && !unplayed.pinned) sim.togglePinHandCard(unplayed.uid);
  }
}

export function runCardMonteCarlo(style: BotStyle, playerId: ManagerId = 'justin', runs = 100, shipIndex = 2) {
  let wins = 0;
  let totalComp = 0;
  let winCompSum = 0;
  let minWinRound = 99;
  let roundsSum = 0;
  let escapeRoundsSum = 0;
  let escapes = 0;
  let saves = 0;
  const outcomes: Partial<Record<MatchOutcome, number>> = {};

  for (let i = 0; i < runs; i++) {
    const sim = new GameSimulation({ shipIndex, playerId, seed: 40000 + i * 43 });

    // The round in which the player took their last turn (the post-exit aftermath
    // fast-forwards `sim.round`, so read it before ending the turn).
    let lastRound = sim.round;
    for (let safety = 0; safety < 30 && sim.outcome === 'ongoing'; safety++) {
      playBotTurn(sim, style);
      lastRound = sim.round;
      sim.endPlayerTurn();
    }

    outcomes[sim.outcome] = (outcomes[sim.outcome] ?? 0) + 1;
    roundsSum += lastRound;
    if (sim.outcome === 'player_escaped' || sim.outcome === 'player_saved_ship') {
      wins++;
      totalComp += sim.player.compEarnedK;
      winCompSum += sim.player.compEarnedK;
      if (lastRound < minWinRound) minWinRound = lastRound;
      if (sim.outcome === 'player_saved_ship') saves++;
      else {
        escapes++;
        escapeRoundsSum += lastRound;
      }
    }
  }

  return {
    winRate: Number((wins / runs).toFixed(3)),
    saveRate: Number((saves / runs).toFixed(3)),
    expectedCompK: Math.round(totalComp / runs),
    avgWinningCompK: wins > 0 ? Math.round(winCompSum / wins) : 0,
    minWinRound: wins > 0 ? minWinRound : null,
    avgRounds: Number((roundsSum / runs).toFixed(1)),
    avgRoundsToEscape: escapes > 0 ? Number((escapeRoundsSum / escapes).toFixed(1)) : null,
    outcomes,
  };
}
