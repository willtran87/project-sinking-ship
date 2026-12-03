import { describe, expect, it } from 'vitest';
import { ALL_MANAGER_IDS, CAMPAIGN_SHIPS, DECK_CARD_CATALOG } from '../src/content/satire';
import { CareerManager } from '../src/core/CareerManager';
import { GameSimulation } from '../src/core/GameSimulation';
import { AP_PER_TURN, MP_PER_TURN } from '../src/core/ShipLayout';

describe('4-Way Tactical Hand, 3-Badge Portfolio & Helipad $TC Bidding', () => {
  it('enforces 4-way battles on every ship, distinct starting traits, and balanced 3-card hands', () => {
    for (const chosenId of ALL_MANAGER_IDS) {
      const career = new CareerManager(42, chosenId);
      expect(career.state.playerId).toBe(chosenId);

      for (let shipIndex = 0; shipIndex < CAMPAIGN_SHIPS.length; shipIndex++) {
        expect(CAMPAIGN_SHIPS[shipIndex].opponentCount).toBe(3);
        const sim = new GameSimulation({
          shipIndex,
          playerId: chosenId,
          seed: 200 + shipIndex,
        });
        expect(sim.playerId).toBe(chosenId);
        expect(sim.activeManagerIds.length).toBe(4);
        expect(sim.playerHand.length).toBe(3);
        expect(sim.rooms.length).toBe(12);
        for (const id of ['recruiter_lounge', 'bridge', 'helipad', 'comms', 'server', 'galley', 'bilge', 'cargo']) {
          expect(sim.rooms.some((r) => r.id === id)).toBe(true);
        }
        // The player always opens the voyage with a full budget.
        expect(sim.isPlayerTurn).toBe(true);
        expect(sim.player.mp).toBe(MP_PER_TURN);
        expect(sim.player.ap).toBe(AP_PER_TURN);

        for (const r of sim.getWorkingRooms()) {
          expect(r.water).toBeGreaterThanOrEqual(0);
          expect(r.water).toBeLessThanOrEqual(4);
        }
      }
    }

    // Justin starts at $330K (+$80K); Brian starts with Hype Badge; Travis starts with Impact Badge!
    const simJ = new GameSimulation({ shipIndex: 0, playerId: 'justin', seed: 11 });
    expect(simJ.player.baseOfferK).toBe(330);
    const simB = new GameSimulation({ shipIndex: 0, playerId: 'brian', seed: 11 });
    expect(simB.player.badges.hype).toBe(true);
    const simT = new GameSimulation({ shipIndex: 0, playerId: 'travis', seed: 11 });
    expect(simT.player.badges.impact).toBe(true);
  });

  it('proves Highest $TC Offer wins a contested 2-Round Helipad Showdown (Touchdown -> Liftoff)', () => {
    const sim = new GameSimulation({ shipIndex: 0, playerId: 'justin', seed: 88 });
    sim.rivalAutoplayEnabled = false;

    // Advance to Round 5 when Chopper #1 touches down!
    while (sim.round < 5) {
      for (const r of sim.getWorkingRooms()) r.water = 0;
      sim.endPlayerTurn();
    }
    expect(sim.helicopter.phase).toBe('hovering');
    expect(sim.helicopter.turnsLeft).toBe(2);

    // Touchdown round holds open for 1 full contested showdown round!
    for (const r of sim.getWorkingRooms()) r.water = 0;
    sim.endPlayerTurn();
    expect(sim.outcome).toBe('ongoing');
    expect(sim.helicopter.phase).toBe('hovering');
    expect(sim.helicopter.turnsLeft).toBe(1);

    // Final Liftoff (Round 6): Justin and Brian both hold a staked seat with 3 Badges; Justin wins!
    sim.player.badges = { hype: true, impact: true, network: true };
    sim.player.badgeTiers = { hype: 1, impact: 1, network: 1 };
    sim.managers.brian.badges = { hype: true, impact: true, network: true };
    sim.managers.brian.badgeTiers = { hype: 1, impact: 1, network: 1 };
    for (const r of sim.getWorkingRooms()) {
      r.water = 0;
      r.crisis = null;
    }

    sim.teleportManager('justin', 'helipad');
    sim.teleportManager('brian', 'helipad');
    sim.player.seatStaked = true;
    sim.managers.brian.seatStaked = true;

    sim.player.baseOfferK = 9950;
    sim.managers.brian.baseOfferK = 780;
    sim.managers.michael.baseOfferK = 500;
    sim.managers.travis.baseOfferK = 500;
    for (const id of sim.activeManagerIds) sim.managers[id].gadgetChargesLeft = 0;
    sim.activeEvent = null;

    expect(sim.getLeadingHelipadBidder()).toBe('justin');
    const expectedComp = sim.calculateLiveCompBreakdown('justin', sim.helicopter.chopperNumber).totalCompK;

    const events = sim.endPlayerTurn();
    expect(events.some((e) => e.type === 'ship_phase_start')).toBe(true);
    expect(events.some((e) => e.type === 'chopper_escape' && e.managerId === 'justin')).toBe(true);
    expect(sim.outcome).toBe('player_escaped');
    // Nobody who escapes later can out-earn $9,950K, so the Top Earner bonus (+25%) applies.
    expect(sim.topEarnerBonusK).toBe(Math.round(expectedComp * 0.25));
    expect(sim.player.compEarnedK).toBe(expectedComp + sim.topEarnerBonusK);
    expect(sim.evaluateVoyageMedals().some((m) => m.id === 'hostile_outbidder')).toBe(true);
  });

  it('supports Manager Loadout kits, [Q] 0-Action Gadgets, [E] Supply Crates, Card+ Upgrades, and randomized CPU Personas', () => {
    const career = new CareerManager(99, 'michael');
    if (!career.meta.unlockAllSandbox) {
      career.toggleUnlockAllSandbox();
    }
    career.updateLoadout({
      gadgetId: 'viral_embargo',
      deckKitId: 'hostile_takeover',
      startingPerkId: 'zero_inbox_trophy',
      shuffleRooms: true,
    });
    career.resetRun(99, 'michael');
    career.upgradeCard('ship_ai_demo');

    expect(career.state.perks).toContain('zero_inbox_trophy');
    expect(career.state.upgradedCards).toContain('ship_ai_demo');

    const sim = new GameSimulation({
      shipIndex: 0,
      playerId: career.state.playerId,
      seed: 314,
      playerGadgetId: career.state.loadout.gadgetId,
      playerDeckCards: career.getActiveDeckCards(),
      playerPerks: career.state.perks,
      upgradedCards: career.state.upgradedCards,
      shuffleRooms: career.state.loadout.shuffleRooms,
    });

    // Every CPU Rival receives a randomized Persona & Active Gadget
    const cpus = sim.activeManagerIds.filter((id) => id !== sim.playerId);
    expect(cpus.length).toBe(3);
    for (const cid of cpus) {
      expect(sim.managers[cid].personaId).toBeDefined();
      expect(sim.managers[cid].gadgetChargesLeft).toBe(1);
    }

    // Shuffled homes: every manager still owns exactly one room, and Deck 1 rooms carry Drain Valves
    for (const id of sim.activeManagerIds) {
      expect(sim.getManagerOwnedRooms(id).length).toBe(1);
    }
    expect(sim.getWorkingRooms().filter((r) => r.deck === 1).every((r) => r.hasDrainValve)).toBe(true);

    // Upgraded card (`ship_ai_demo+`) pre-bakes +$80K into display summary, and prints its range
    const upSummary = sim.getCardDisplaySummary('ship_ai_demo');
    expect(upSummary.upgraded).toBe(true);
    expect(upSummary.rangeLabel).toBe('ON-SITE');
    expect(upSummary.apCost).toBe(1);

    // [Q] Gadget (`viral_embargo`) costs 0 Actions and arms a +$150K next-card boost.
    // It is an action, so it locks in any moves made before it.
    const startAp = sim.player.ap;
    expect(sim.canUsePlayerGadget()).toBe(true);
    expect(sim.usePlayerGadget().length).toBeGreaterThan(0);
    expect(sim.player.ap).toBe(startAp);
    expect(sim.player.embargoActive).toBe(true);
    expect(sim.canUndo).toBe(false);

    // [E] Supply Crate 0-Action activation (`offer_wire`)
    const startOffer = sim.player.baseOfferK;
    sim.player.heldLoot = 'offer_wire';
    expect(sim.canUsePlayerLoot()).toBe(true);
    expect(sim.usePlayerLoot().length).toBeGreaterThan(0);
    expect(sim.player.heldLoot).toBeNull();
    expect(sim.player.ap).toBe(startAp);
    expect(sim.player.baseOfferK).toBeGreaterThan(startOffer);
  });

  it('undoes moves freely, but a card play commits the turn so far', () => {
    const sim = new GameSimulation({ shipIndex: 0, playerId: 'justin', seed: 777 });
    const startRoom = sim.player.roomId;
    const neighbour = sim.getReachableRooms(sim.playerId).find((r) => r.inBudget)!;

    expect(sim.movePlayerToRoom(neighbour.roomId).length).toBeGreaterThan(0);
    expect(sim.player.roomId).toBe(neighbour.roomId);
    expect(sim.undoLastStep()).toBe(true);
    expect(sim.player.roomId).toBe(startRoom);
    expect(sim.player.mp).toBe(MP_PER_TURN);

    const slot = sim.playerHand.find(
      (s) => !DECK_CARD_CATALOG[s.cardId].selfTarget && sim.getBestTargetForCard(s.cardId) !== null,
    )!;
    const targetRoomId = sim.getBestTargetForCard(slot.cardId)!;
    const def = DECK_CARD_CATALOG[slot.cardId];
    const apBefore = sim.player.ap;

    expect(sim.playHandCard(slot.uid, targetRoomId).length).toBeGreaterThan(0);
    expect(sim.playerHand.find((s) => s.uid === slot.uid)?.played).toBe(true);
    expect(sim.player.ap).toBe(apBefore - def.apCost);
    if (def.badgeGranted) {
      expect(sim.player.badges[def.badgeGranted]).toBe(true);
    }
    expect(sim.canUndo).toBe(false);
    expect(sim.undoLastStep()).toBe(false);
  });

  it('enforces printed AP costs, dedicated rival turns, 2-Tier Gold Seals, Pinning, and Workshop / Quotas', () => {
    const sim = new GameSimulation({ shipIndex: 0, playerId: 'travis', seed: 505 });
    sim.teleportManager('travis', 'infra');
    sim.lockSprintUndoBaseline();

    // Distance never changes a card's AP cost any more: it costs Move Points instead.
    expect(sim.getCardApCostForRoom('refactor_sprint', 'infra')).toBe(1);
    expect(sim.getCardApCostForRoom('refactor_sprint', 'promenade')).toBe(1);
    expect(sim.getCardApCostForRoom('exec_coffee_chat', 'recruiter_lounge')).toBe(1);
    expect(sim.getCardRoomPreviews('exec_coffee_chat').recruiter_lounge.mpCost).toBe(6); // three decks up the west ladder

    // Rivals never act during the player's turn: walking leaves every rival untouched.
    const rivalId = sim.activeManagerIds.find((id) => id !== sim.playerId)!;
    const rivalBefore = { room: sim.managers[rivalId].roomId, offer: sim.managers[rivalId].baseOfferK };
    expect(sim.movePlayerToRoom('server').length).toBeGreaterThan(0);
    expect(sim.player.ap).toBe(AP_PER_TURN);
    expect(sim.managers[rivalId].roomId).toBe(rivalBefore.room);
    expect(sim.managers[rivalId].baseOfferK).toBe(rivalBefore.offer);
    expect(sim.undoLastStep()).toBe(true);

    // 2-Tier Gold Seals: Chopper #2 requires 2 Gold ★★ Seals!
    sim.player.badges = { hype: true, impact: true, network: true };
    sim.player.badgeTiers = { hype: 1, impact: 1, network: 1 };
    for (const r of sim.getWorkingRooms()) r.water = 0;
    expect(sim.canManagerBoardChopper(sim.player, 1)).toBe(true);
    expect(sim.canManagerBoardChopper(sim.player, 2)).toBe(false);
    expect(sim.advanceBadgeTier('travis', 'impact')).toBe(2);
    expect(sim.advanceBadgeTier('travis', 'hype')).toBe(2);
    expect(sim.canManagerBoardChopper(sim.player, 2)).toBe(true);

    // Card Pinning [P] retains an unplayed card across End of Turn!
    const pinTarget = sim.playerHand[0];
    expect(sim.togglePinHandCard(pinTarget.uid)).toBe(true);
    expect(pinTarget.pinned).toBe(true);
    sim.endPlayerTurn();
    expect(sim.playerHand[0].cardId).toBe(pinTarget.cardId);

    // Executive Workshop Deck Thinning, Gadget Overclock & SEV-0 Quota Gate!
    const career = new CareerManager(77, 'justin');
    career.updateLoadout({ difficulty: 'sev0' });
    career.resetRun(77, 'justin');
    career.state.signingCashK = 300;
    const kitSize = career.getActiveDeckCards().length;
    const firstCard = career.getActiveDeckCards()[0];
    expect(career.shredCardFromKit(firstCard, 80)).toBe(true);
    expect(career.getActiveDeckCards().length).toBe(kitSize - 1);
    expect(career.overclockGadget(105)).toBe(true);
    expect(career.state.gadgetOverclocks).toBe(1);

    // Advance to Quarter 2 (`index = 1`, quota `$1,500K`) and test missed quota under SEV-0!
    career.state.currentShipIndex = 1;
    career.state.totalCompK = 400;
    const res = career.recordShipVictory({
      shipName: 'M.V. Series A Pivot',
      escapedOrder: ['justin'],
      sunkManager: 'brian',
      playerCompK: 600, // 400 + 600 = $1,000K < $1,500K Quota!
      offerTitle: 'Lateral EM',
      grifts: 0,
      realFixes: 2,
      engineersBurned: 0,
    });
    expect(res.quotaFailedLayoff).toBe(true);
  });

  it('supports Principled Fix vs Disguised AI Shortcut, Git Blame clawbacks, Post-Exit Outbids, and Save-the-Ship Turnaround Wins', () => {
    // 1. Disguised AI Shortcut vs Git Blame Audit (both ON-SITE)
    const sim = new GameSimulation({ shipIndex: 0, playerId: 'justin', seed: 909 });
    const myRoom = sim.getManagerOwnedRooms('justin')[0];
    sim.teleportManager('justin', myRoom.id);
    myRoom.water = 1;

    // Player plants an AI Shortcut: room looks 'patched' with a 2-round hidden defect!
    expect(sim.executeDirectAiShortcut(myRoom.id).length).toBeGreaterThan(0);
    expect(myRoom.patchState).toBe('patched');
    expect(myRoom.latentDefect?.authorId).toBe('justin');
    expect(myRoom.latentDefect?.turnsLeft).toBe(2);

    // Plant a rival hidden AI shortcut in a room within walking range and catch it with Git Blame!
    const adjRoom = sim
      .getWorkingRooms()
      .filter((r) => r.id !== myRoom.id && r.water <= 1)
      .sort((a, b) => sim.findShortestPath('justin', a.id).mpCost - sim.findShortestPath('justin', b.id).mpCost)[0];
    const walkCost = sim.findShortestPath('justin', adjRoom.id).mpCost;
    expect(walkCost).toBeLessThanOrEqual(sim.player.mp);
    const culpritId = sim.activeManagerIds.find((id) => id !== 'justin')!;
    adjRoom.patchState = 'patched';
    adjRoom.patchedBy = culpritId;
    adjRoom.latentDefect = { authorId: culpritId, turnsLeft: 1 };
    sim.managers[culpritId].baseOfferK = 1000;
    const culpritBefore = sim.managers[culpritId].baseOfferK;
    const playerBefore = sim.player.baseOfferK;
    const mpBefore = sim.player.mp;

    const opts = sim.getDirectRoomDilemmaOptions(adjRoom.id);
    expect(opts.onSite).toBe(false);
    expect(opts.apCost).toBe(1);
    expect(opts.mpCost).toBe(walkCost);

    expect(sim.executeDirectGitBlame(adjRoom.id).length).toBeGreaterThan(0);
    expect(sim.player.roomId).toBe(adjRoom.id); // had to walk there
    expect(sim.player.mp).toBe(mpBefore - walkCost);
    expect(adjRoom.patchState).toBe('reinforced');
    expect(adjRoom.latentDefect).toBeNull();
    expect(sim.managers[culpritId].exposedTurns).toBe(2);
    expect(sim.managers[culpritId].baseOfferK).toBe(culpritBefore - 220);
    expect(sim.player.baseOfferK).toBeGreaterThanOrEqual(playerBefore + 300);

    // 2. Post-Exit Aftermath: Escaping Chopper #1 with tiny $TC gets outbid by a Whale rival!
    const simOutbid = new GameSimulation({ shipIndex: 0, playerId: 'justin', seed: 404 });
    simOutbid.rivalAutoplayEnabled = false;
    while (simOutbid.round < 6) {
      for (const r of simOutbid.getWorkingRooms()) r.water = 0;
      simOutbid.endPlayerTurn();
    }
    for (const r of simOutbid.getWorkingRooms()) {
      r.water = 0;
      r.crisis = null;
      r.forecastCrisis = null;
      r.deepForecast = null;
      r.latentDefect = null;
    }
    const whaleId = simOutbid.activeManagerIds.find((id) => id !== 'justin')!;
    for (const id of simOutbid.activeManagerIds) {
      simOutbid.managers[id].gadgetChargesLeft = 0;
      if (id !== 'justin' && simOutbid.managers[id].status === 'active') {
        simOutbid.teleportManager(id, 'bridge');
      }
    }
    simOutbid.player.badges = { hype: true, impact: true, network: true };
    simOutbid.player.badgeTiers = { hype: 1, impact: 1, network: 1 };
    simOutbid.player.baseOfferK = 350;
    simOutbid.teleportManager('justin', 'helipad');
    simOutbid.player.seatStaked = true;

    simOutbid.managers[whaleId].status = 'active';
    simOutbid.managers[whaleId].agenda = 'parachute_whale';
    simOutbid.managers[whaleId].personaId = 'whale';
    simOutbid.managers[whaleId].badges = { hype: true, impact: true, network: true };
    simOutbid.managers[whaleId].badgeTiers = { hype: 2, impact: 2, network: 2 };
    simOutbid.managers[whaleId].baseOfferK = 2400;

    simOutbid.endPlayerTurn();
    // Banking is safe: escaping is still a win, but being out-earned forfeits the Top Earner bonus.
    expect(simOutbid.outcome).toBe('player_escaped');
    expect(simOutbid.topEarnerBonusK).toBe(0);
    expect(simOutbid.outbidByRivalId).not.toBeNull();
    expect(simOutbid.managers[simOutbid.outbidByRivalId!].compEarnedK).toBeGreaterThan(
      simOutbid.player.compEarnedK,
    );
    expect(simOutbid.postExitLog.length).toBeGreaterThan(0);

    // 3. Save-the-Ship Turnaround Victory (`player_saved_ship`): enough Reinforced rooms on Round 6+!
    const simSave = new GameSimulation({ shipIndex: 0, playerId: 'travis', seed: 616 });
    simSave.rivalAutoplayEnabled = false;
    simSave.sprint = 6;
    simSave.player.badges.impact = true;
    simSave.player.stats.realFixes = 3;
    for (const id of simSave.activeManagerIds) simSave.managers[id].gadgetChargesLeft = 0;
    const working = simSave.getWorkingRooms();
    working.forEach((r, i) => {
      r.water = 0;
      r.crisis = null;
      r.forecastCrisis = null;
      r.latentDefect = null;
      // Exactly the target number reinforced, all by the player.
      if (i < simSave.saveShipReinforcedTarget) {
        r.patchState = 'reinforced';
        r.patchedBy = 'travis';
      } else {
        r.patchState = 'none';
      }
    });
    expect(simSave.reinforcedRoomCount).toBe(simSave.saveShipReinforcedTarget);
    simSave.pauseLeaksNextTurn = true; // calm seas for this one Ship Phase
    simSave.endPlayerTurn();
    expect(simSave.outcome).toBe('player_saved_ship');
    expect(simSave.saviorWinnerId).toBe('travis');
    expect(simSave.player.compEarnedK).toBeGreaterThanOrEqual(2200);
    expect(simSave.evaluateVoyageMedals().some((m) => m.id === 'turnaround_savior')).toBe(true);

    // Riding on rivals' steel does not count: with too few of your own reinforced rooms there is no save.
    const simFree = new GameSimulation({ shipIndex: 0, playerId: 'travis', seed: 617 });
    simFree.rivalAutoplayEnabled = false;
    simFree.sprint = 6;
    simFree.player.badges.impact = true;
    simFree.player.stats.realFixes = 3;
    const rival = simFree.activeManagerIds.find((id) => id !== 'travis')!;
    for (const r of simFree.getWorkingRooms()) {
      r.water = 0;
      r.crisis = null;
      r.forecastCrisis = null;
      r.patchState = 'reinforced';
      r.patchedBy = rival;
    }
    simFree.pauseLeaksNextTurn = true;
    simFree.endPlayerTurn();
    expect(simFree.outcome).toBe('ongoing');
  });
});
